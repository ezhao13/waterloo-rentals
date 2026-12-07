import { createHash } from 'node:crypto';

import { findNeighbourhood } from '@wr/shared';
import OpenAI from 'openai';

import type { Config } from '../../config/env.js';
import type { ListingRow } from '../../db/types.js';

/** listings.embedding is vector(1536): text-embedding-3-small's native size. */
export const EMBEDDING_DIMENSIONS = 1536;

export interface Embedder {
  /** Stored with each vector, so a model change re-embeds everything. */
  readonly model: string;
  /** One vector per text, in the same order. */
  embed(texts: string[]): Promise<number[][]>;
}

/** Embeddings through the OpenAI API (or a compatible fake at `baseUrl`). */
export function createOpenAIEmbedder(
  openai: NonNullable<Config['openai']>,
  { timeoutMs = 15_000, maxRetries = 2 }: { timeoutMs?: number; maxRetries?: number } = {},
): Embedder {
  const client = new OpenAI({
    apiKey: openai.apiKey,
    baseURL: openai.baseUrl ?? undefined,
    timeout: timeoutMs,
    maxRetries,
  });
  const model = openai.embeddingModel;
  return {
    model,
    async embed(texts) {
      if (texts.length === 0) return [];
      const response = await client.embeddings.create({
        model,
        input: texts,
        encoding_format: 'float',
      });
      const vectors: (number[] | undefined)[] = new Array<undefined>(texts.length);
      for (const item of response.data) vectors[item.index] = item.embedding;
      return Array.from(vectors, (vector, i) => {
        if (vector?.length !== EMBEDDING_DIMENSIONS || !vector.every(Number.isFinite)) {
          throw new Error(
            `embedding ${i} from ${model} has ${vector?.length ?? 'no'} dimensions, expected ${EMBEDDING_DIMENSIONS}`,
          );
        }
        return vector;
      });
    },
  };
}

type EmbeddedFields = Pick<ListingRow, 'title' | 'description' | 'neighbourhood' | 'street'>;

/**
 * What a listing's embedding is computed from: the words that describe it.
 * Numbers (rent, bedrooms) are left to the hard filters, which match them exactly.
 */
export function listingEmbeddingText(listing: EmbeddedFields): string {
  const place = findNeighbourhood(listing.neighbourhood);
  const where = place ? `${place.name}, ${place.city}` : listing.neighbourhood;
  return `${listing.title}\n${where}. ${listing.street}.\n${listing.description}`;
}

/** Stored as embedding_hash: an unchanged text is never embedded twice. */
export function embeddingHash(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}
