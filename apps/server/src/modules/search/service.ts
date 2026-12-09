import {
  canonicalFilters,
  heuristicFilterArgs,
  LIMITS,
  modelArgsToFilters,
  normalizeFilters,
  SearchFiltersSchema,
  todayInWaterloo,
  type SearchFilters,
} from '@wr/shared';
import { z } from 'zod';

import type { AppDeps } from '../../deps.js';
import { parseInput } from '../../graphql/errors.js';
import { LISTINGS_VERSION } from '../listings/service.js';
import { createOpenAIEmbedder, EMBEDDING_DIMENSIONS, embeddingHash } from './embeddings.js';
import { parseRentalQuery } from './parser.js';
import { loadHits, RankedMatches, rankListings } from './ranking.js';
import type { SearchMode, SearchResultParent } from './types.js';

const DAY = 86_400;
const Inputs = z
  .object({
    query: z.string().trim().min(1).max(LIMITS.queryMaxLength).nullish(),
    filters: SearchFiltersSchema.nullish(),
  })
  .refine((v) => v.query != null || v.filters != null, {
    path: ['query'],
    message: 'Enter a search or supply filters.',
  });
const Parsed = z.object({ filters: SearchFiltersSchema, dropped: z.array(z.string()) });
const EncodedVector = z.base64().length(Math.ceil((EMBEDDING_DIMENSIONS * 4) / 3) * 4);

function packVector(vector: number[]) {
  const buffer = Buffer.alloc(EMBEDDING_DIMENSIONS * 4);
  vector.forEach((n, i) => buffer.writeFloatLE(n, i * 4));
  return buffer.toString('base64');
}

function unpackVector(encoded: string) {
  const buffer = Buffer.from(encoded, 'base64');
  if (buffer.length !== EMBEDDING_DIMENSIONS * 4) return null;
  const vector = Array.from({ length: EMBEDDING_DIMENSIONS }, (_, i) => buffer.readFloatLE(i * 4));
  return vector.every(Number.isFinite) && vector.some((n) => n !== 0) ? vector : null;
}

/** Every paid request consumes global budget. The per-person limits count searches. */
function spendAllowance(deps: AppDeps, identity: string) {
  let admitted = false;
  return async () => {
    if (!admitted) {
      for (const [name, limit, windowMs] of [
        ['ai-minute', deps.config.rateLimits.aiPerMinute, 60_000],
        ['ai-day', deps.config.rateLimits.aiPerDay, DAY * 1000],
      ] as const) {
        if (!(await deps.limiter.hit({ name, limit, windowMs }, identity)).allowed)
          throw new Error('Search limit');
      }
      admitted = true;
    }
    if (
      !(
        await deps.limiter.hit(
          { name: 'ai-budget', limit: deps.config.ai.dailyBudget, windowMs: DAY * 1000 },
          'global',
        )
      ).allowed
    ) {
      throw new Error('Search budget');
    }
  };
}

export async function searchRentals(
  deps: AppDeps,
  identity: string,
  args: { query?: string | null; filters?: unknown },
): Promise<SearchResultParent> {
  const start = performance.now();
  const input = parseInput(Inputs, args);
  const query = input.query?.normalize('NFKC').replace(/\s+/g, ' ').trim() ?? '';
  const today = todayInWaterloo(deps.now());
  const openai = deps.config.openai;
  const spend = spendAllowance(deps, identity);
  let filters: SearchFilters = normalizeFilters({});
  let mode: SearchMode = 'KEYWORD';
  let notice: string | null = null;
  if (query) {
    let interpreted = false;
    if (openai) {
      const parseKey =
        'parse:v1:' + embeddingHash(JSON.stringify([openai.model, today, query.toLowerCase()]));
      try {
        let parsed = await deps.cache.get(parseKey, Parsed);
        if (!parsed) {
          await spend();
          parsed = await parseRentalQuery(openai, query, today);
          await deps.cache.set(parseKey, parsed, DAY);
        }
        filters = normalizeFilters(parsed.filters);
        mode = 'AI';
        interpreted = true;
        if (parsed.dropped.length)
          notice = 'Some preferences could not be interpreted. Check the filters below.';
      } catch {
        deps.logger.info('search interpretation fell back to keywords');
      }
    }
    if (!interpreted) {
      filters = modelArgsToFilters(heuristicFilterArgs(query, today));
      notice = 'Using keyword search. Check how your words were interpreted below.';
    }
  }
  filters = normalizeFilters(parseInput(SearchFiltersSchema, { ...filters, ...input.filters }));
  const words = filters.semanticQuery ?? query;
  let vector: number[] | null = null;
  let embeddingKey: string | null = null;
  if (openai && words && (mode === 'AI' || !query)) {
    const key = 'emb:v1:' + openai.embeddingModel + ':' + embeddingHash(words);
    try {
      const encoded = await deps.cache.get(key, EncodedVector);
      if (encoded) vector = unpackVector(encoded);
      // Filter edits may reuse a vector, but never trigger another model call.
      if (!vector && query) {
        await spend();
        const [first] = await createOpenAIEmbedder(openai, {
          timeoutMs: 4000,
          maxRetries: 0,
        }).embed([words]);
        if (!first?.some((n) => n !== 0)) throw new Error('No search vector');
        vector = first;
        await deps.cache.set(key, packVector(first), DAY * 30);
      }
      if (vector) {
        mode = 'AI';
        embeddingKey = key;
      }
    } catch {
      mode = 'KEYWORD';
      notice = 'Your filters still apply. Results are ranked by keywords.';
    }
  }
  const version = await deps.cache.version(LISTINGS_VERSION);
  const key =
    'search:v1:' +
    version +
    ':' +
    embeddingHash(JSON.stringify([canonicalFilters(filters), words, embeddingKey]));
  let matches = version === null ? undefined : await deps.cache.get(key, RankedMatches);
  const cached = matches !== undefined;
  if (!matches) {
    matches = await rankListings(
      deps.db,
      filters,
      vector,
      openai?.embeddingModel ?? null,
      words,
    ).execute();
    if (version !== null) await deps.cache.set(key, matches, 120);
  }
  const hits = await loadHits(deps.db, matches, filters, deps.now());
  return { mode, filters, notice, hits, cached, tookMs: Math.round(performance.now() - start) };
}
