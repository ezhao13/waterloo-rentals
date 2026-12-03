import { http, HttpResponse, type JsonBodyType } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import {
  createOpenAIEmbedder,
  EMBEDDING_DIMENSIONS,
  embeddingHash,
  listingEmbeddingText,
} from './embeddings.js';

const BASE_URL = 'https://openai.example.test/v1';
const OPENAI = {
  apiKey: 'sk-test-0000000000000000',
  model: 'gpt-6-luna',
  reasoningEffort: 'none' as const,
  embeddingModel: 'text-embedding-3-small',
  baseUrl: BASE_URL,
};

const vector = (seed: number, length = EMBEDDING_DIMENSIONS) =>
  Array.from({ length }, (_, i) => ((seed * 31 + i) % 17) / 17);

const requests: { auth: string | null; body: Record<string, unknown> }[] = [];
const respondInOrder = (input: string[]): JsonBodyType => ({
  object: 'list',
  model: 'text-embedding-3-small',
  usage: { prompt_tokens: 10, total_tokens: 10 },
  // Out of order on purpose: the client must place vectors by `index`.
  data: input
    .map((_, index) => ({ object: 'embedding', index, embedding: vector(index) }))
    .reverse(),
});
let respond = respondInOrder;

const network = setupServer(
  http.post(`${BASE_URL}/embeddings`, async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    requests.push({ auth: request.headers.get('authorization'), body });
    return HttpResponse.json(respond(body.input as string[]));
  }),
);

beforeAll(() => {
  network.listen({
    onUnhandledFrame({ defaults }) {
      defaults.error();
    },
  });
});
afterEach(() => {
  requests.length = 0;
  respond = respondInOrder;
  network.resetHandlers();
});
afterAll(() => {
  network.close();
});

describe('createOpenAIEmbedder', () => {
  it('sends one request for a batch and returns the vectors in input order', async () => {
    const embedder = createOpenAIEmbedder(OPENAI);
    const vectors = await embedder.embed(['first', 'second', 'third']);

    expect(embedder.model).toBe('text-embedding-3-small');
    expect(vectors).toEqual([vector(0), vector(1), vector(2)]);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toEqual({
      auth: `Bearer ${OPENAI.apiKey}`,
      body: {
        model: 'text-embedding-3-small',
        input: ['first', 'second', 'third'],
        encoding_format: 'float',
      },
    });
  });

  it('makes no request for nothing', async () => {
    expect(await createOpenAIEmbedder(OPENAI).embed([])).toEqual([]);
    expect(requests).toHaveLength(0);
  });

  it('refuses vectors that would not fit the column', async () => {
    respond = (input) => ({
      object: 'list',
      model: 'text-embedding-3-large',
      usage: { prompt_tokens: 1, total_tokens: 1 },
      data: input.map((_, index) => ({
        object: 'embedding',
        index,
        embedding: vector(index, 3072),
      })),
    });
    await expect(createOpenAIEmbedder(OPENAI).embed(['x'])).rejects.toThrow(/3072 dimensions/);
  });
});

describe('listingEmbeddingText', () => {
  const listing = {
    title: 'Room near campus',
    description: 'A quiet furnished room in a shared house.',
    neighbourhood: 'northdale',
    street: 'Lester St near Columbia St W',
  };

  it('describes the listing in words, with its neighbourhood by name', () => {
    expect(listingEmbeddingText(listing)).toBe(
      'Room near campus\nNorthdale, Waterloo. Lester St near Columbia St W.\nA quiet furnished room in a shared house.',
    );
  });

  it('hashes to a value that changes only when the text does', () => {
    const text = listingEmbeddingText(listing);
    expect(embeddingHash(text)).toBe(embeddingHash(listingEmbeddingText({ ...listing })));
    expect(embeddingHash(text)).toMatch(/^[0-9a-f]{64}$/);
    expect(
      embeddingHash(listingEmbeddingText({ ...listing, description: `${listing.description} ` })),
    ).not.toBe(embeddingHash(text));
  });
});
