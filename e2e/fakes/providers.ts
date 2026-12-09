import { createHash, createHmac, randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { heuristicFilterArgs, MODEL_FILTER_TOOL_NAME, todayInWaterloo } from '@wr/shared';

export const LOCAL_WEBHOOK_SECRET = 'whsec_localdevelopmentonly';
export const LOCAL_STRIPE_KEY = 'sk_test_localdevelopmentonly';
export const LOCAL_OPENAI_KEY = 'sk-local-development-only';

async function readBody(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const bytes = Buffer.from(chunk as Uint8Array);
    size += bytes.length;
    if (size > 256000) throw new Error('Too large');
    chunks.push(bytes);
  }
  return Buffer.concat(chunks).toString('utf8');
}
function json(res: ServerResponse, body: unknown, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}
function encodeText(text: string) {
  const vector = Array<number>(1536).fill(0);
  for (const word of text.toLowerCase().match(/[a-z0-9]+/g) ?? ['empty']) {
    const i = createHash('sha256').update(word).digest().readUInt16LE() % vector.length;
    vector[i] = (vector[i] ?? 0) + 1;
  }
  return vector;
}
interface LocalSession {
  id: string;
  object: 'checkout.session';
  url: string;
  mode: 'payment';
  livemode: false;
  client_reference_id: string;
  metadata: { bookingId: string };
  currency: 'cad';
  amount_total: number;
  payment_intent: string | null;
  payment_status: 'paid' | 'unpaid';
  status: 'open' | 'complete' | 'expired';
  success_url: string;
  expires_at: number;
}
interface LocalRefund {
  id: string;
  status: 'succeeded';
  payment_intent: string;
  metadata: { bookingId: string; attempt: string };
}
export function providerServer({
  webhookUrl,
  appOrigin,
}: {
  webhookUrl: string;
  appOrigin: string;
}) {
  for (const address of [webhookUrl, appOrigin]) {
    if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(address).hostname))
      throw new Error('Local providers require loopback URLs');
  }
  const sessions = new Map<string, LocalSession>();
  const refunds = new Map<string, LocalRefund>();
  const keys = new Map<string, { body: string; response: unknown }>();
  async function handle(req: IncomingMessage, res: ServerResponse) {
    const base = 'http://127.0.0.1:' + req.socket.localPort;
    const url = new URL(req.url ?? '/', base);
    const path = url.pathname;
    if (path === '/health') return json(res, { ok: true });
    if (path.startsWith('/pay/')) {
      const s = sessions.get(path.slice(5));
      if (!s) return json(res, {}, 404);
      if (req.method === 'GET') {
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'Content-Security-Policy':
            "default-src 'none'; form-action 'self' " +
            new URL(appOrigin).origin +
            "; frame-ancestors 'none'",
        });
        res.end(
          '<!doctype html><html lang="en"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Local checkout</title><main><h1>Local checkout</h1><p>Test deposit: CAD ' +
            (s.amount_total / 100).toFixed(2) +
            '</p><form method="post"><button>Complete test payment</button></form></main></html>',
        );
        return;
      }
      if (req.method !== 'POST' || (req.headers.origin && req.headers.origin !== base))
        return json(res, {}, 403);
      if (s.status === 'expired' || (s.status !== 'complete' && s.expires_at <= Date.now() / 1000))
        return json(res, { error: 'Checkout expired' }, 409);
      s.status = 'complete';
      s.payment_status = 'paid';
      s.payment_intent ??= 'pi_' + randomUUID();
      const t = Math.floor(Date.now() / 1000);
      const payload = JSON.stringify({
        id: 'evt_' + s.id,
        type: 'checkout.session.completed',
        created: t,
        livemode: false,
        data: { object: s },
      });
      const sig = createHmac('sha256', LOCAL_WEBHOOK_SECRET)
        .update(t + '.' + payload)
        .digest('hex');
      const delivered = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Stripe-Signature': 't=' + t + ',v1=' + sig,
        },
        body: payload,
      });
      if (!delivered.ok) return json(res, { error: 'Local webhook delivery failed' }, 502);
      res.writeHead(303, { Location: s.success_url });
      res.end();
      return;
    }
    if (req.headers.authorization === 'Bearer ' + LOCAL_OPENAI_KEY && req.method === 'POST') {
      const body = JSON.parse(await readBody(req)) as { input: string | string[]; model: string };
      if (path === '/v1/responses' && typeof body.input === 'string')
        return json(res, {
          status: 'completed',
          output: [
            {
              type: 'function_call',
              name: MODEL_FILTER_TOOL_NAME,
              arguments: JSON.stringify(
                heuristicFilterArgs(body.input, todayInWaterloo(new Date())),
              ),
            },
          ],
        });
      if (path === '/v1/embeddings' && Array.isArray(body.input))
        return json(res, {
          object: 'list',
          model: body.model,
          data: body.input.map((s, index) => ({
            object: 'embedding',
            index,
            embedding: encodeText(s),
          })),
        });
    }
    if (req.headers.authorization !== 'Bearer ' + LOCAL_STRIPE_KEY) return json(res, {}, 401);
    const raw = await readBody(req);
    const form = new URLSearchParams(raw);
    const key = req.headers['idempotency-key'];
    const saved = typeof key === 'string' ? keys.get(key) : null;
    if (saved) {
      return saved.body === raw
        ? json(res, saved.response)
        : json(res, { error: { message: 'Idempotency parameters changed' } }, 400);
    }
    const send = (data: unknown) => {
      if (typeof key === 'string') keys.set(key, { body: raw, response: data });
      json(res, data);
    };
    if (path === '/v1/checkout/sessions' && req.method === 'POST') {
      const returnUrl = new URL(form.get('success_url') ?? '/', appOrigin);
      if (returnUrl.origin !== appOrigin) return json(res, {}, 400);
      const id = 'cs_test_' + randomUUID();
      const s: LocalSession = {
        id,
        object: 'checkout.session',
        url: base + '/pay/' + id,
        mode: 'payment',
        livemode: false,
        client_reference_id: form.get('client_reference_id') ?? '',
        metadata: { bookingId: form.get('metadata[bookingId]') ?? '' },
        currency: 'cad',
        amount_total: Number(form.get('line_items[0][price_data][unit_amount]')),
        payment_intent: null,
        payment_status: 'unpaid',
        status: 'open',
        success_url: returnUrl.href,
        expires_at: Number(form.get('expires_at')),
      };
      sessions.set(id, s);
      send(s);
      return;
    }
    if (path.startsWith('/v1/checkout/sessions/')) {
      const s = sessions.get(path.split('/')[4] ?? '');
      if (!s) return json(res, {}, 404);
      if (req.method === 'POST' && path.endsWith('/expire')) {
        if (s.status !== 'open')
          return json(res, { error: { message: 'Session is no longer open' } }, 400);
        s.status = 'expired';
      }
      return json(res, s);
    }
    if (path === '/v1/refunds' && req.method === 'POST') {
      const r: LocalRefund = {
        id: 're_' + randomUUID(),
        payment_intent: form.get('payment_intent') ?? '',
        status: 'succeeded',
        metadata: {
          bookingId: form.get('metadata[bookingId]') ?? '',
          attempt: form.get('metadata[attempt]') ?? '',
        },
      };
      refunds.set(r.id, r);
      send(r);
      return;
    }
    if (path === '/v1/refunds')
      return json(res, {
        data: [...refunds.values()].filter(
          (r) => r.payment_intent === url.searchParams.get('payment_intent'),
        ),
        has_more: false,
      });
    if (path.startsWith('/v1/refunds/'))
      return json(res, refunds.get(path.slice(12)) ?? {}, refunds.has(path.slice(12)) ? 200 : 404);
    return json(res, {}, 404);
  }
  return createServer((req, res) => {
    void handle(req, res).catch(() => {
      json(res, { error: 'Invalid local provider request' }, 400);
    });
  });
}
