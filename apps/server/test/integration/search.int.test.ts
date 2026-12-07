import { emptyModelArgs, MODEL_FILTER_TOOL_NAME } from '@wr/shared';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import pgvector from 'pgvector';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { insertListing, insertUser } from '../helpers/factories.js';
import { createTestApp, gqlBody, type TestApp } from '../helpers/test-app.js';

const base = 'http://localhost:19991/v1';
const vector = (first: number) => [first, 1 - first, ...Array<number>(1534).fill(0)];
const document = `query ($query: String, $filters: SearchFiltersInput) {
  search(query: $query, filters: $filters) { mode cached notice filters { maxRentCents semanticQuery }
    hits { similarity listing { id } } }
}`;
let parses = 0;
let embeds = 0;
const network = setupServer(
  http.post(base + '/responses', async ({ request }) => {
    const body = await request.json();
    expect(body).toMatchObject({
      store: false,
      tool_choice: { type: 'function', name: MODEL_FILTER_TOOL_NAME },
      tools: [{ strict: true }],
    });
    parses++;
    return HttpResponse.json({
      status: 'completed',
      output: [
        {
          type: 'function_call',
          name: MODEL_FILTER_TOOL_NAME,
          arguments: JSON.stringify({ ...emptyModelArgs(), maxRent: 1000, semanticQuery: 'quiet' }),
        },
      ],
    });
  }),
  http.post(base + '/embeddings', () => {
    embeds++;
    return HttpResponse.json({ data: [{ index: 0, embedding: vector(1) }] });
  }),
);
let app: TestApp;
let first: string;
let second: string;
beforeAll(async () => {
  network.listen({
    onUnhandledFrame({ frame, defaults }) {
      const { request } = frame.data as { request?: Request };
      if (request && new URL(request.url).pathname === '/api/graphql') return;
      defaults.error();
    },
  });
  app = await createTestApp({
    OPENAI_API_KEY: 'sk-local-testing-only',
    OPENAI_BASE_URL: base,
    RATE_LIMIT_AI_PER_MINUTE: '1',
  });
  const owner = await insertUser(app.deps.db, { role: 'LANDLORD' });
  const make = (n: number, rent: number) =>
    insertListing(app.deps.db, owner.id, {
      rent_cents: rent,
      deposit_cents: 50000,
      embedding: pgvector.toSql(vector(n)),
      embedding_model: 'text-embedding-3-small',
      embedding_hash: 'a'.repeat(64),
    });
  first = (await make(1, 100000)).id;
  second = (await make(0, 80000)).id;
  await make(1, 180000);
});
afterAll(async () => {
  network.close();
  await app?.close();
});

describe('ranked rental search', () => {
  it('applies hard filters before cosine ranking and rechecks visibility on a Redis hit', async () => {
    const vars = { query: 'a quiet place under $1000' };
    const run = async (vars: Record<string, unknown>) => {
      const response = gqlBody<{
        search: { mode: string; cached: boolean; hits: { listing: { id: string } }[] };
      }>(await app.graphql(document, vars));
      expect(response.errors).toBeUndefined();
      return response.data!.search;
    };
    const initial = await run(vars);
    expect(initial).toMatchObject({ mode: 'AI', cached: false, filters: { maxRentCents: 100000 } });
    expect(initial.hits.map((h) => h.listing.id)).toEqual([first, second]);
    await app.deps.db
      .updateTable('listings')
      .set({ status: 'ARCHIVED' })
      .where('id', '=', first)
      .execute();
    const repeat = await run(vars);
    expect(repeat.cached).toBe(true);
    expect(repeat.hits.map((h) => h.listing.id)).toEqual([second]);
    const edited = await run({ filters: { semanticQuery: 'quiet', sort: 'PRICE_ASC' } });
    expect(edited.mode).toBe('AI');
    const limited = await run({ query: 'another room under $900' });
    expect(limited).toMatchObject({ mode: 'KEYWORD', filters: { maxRentCents: 90000 } });
    expect([parses, embeds]).toEqual([1, 1]);
  });
});
