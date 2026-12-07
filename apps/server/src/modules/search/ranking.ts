import { LIMITS, type SearchFilters } from '@wr/shared';
import { sql, type RawBuilder } from 'kysely';
import pgvector from 'pgvector';
import { z } from 'zod';

import type { Db } from '../../db/pool.js';
import { distanceKmSql, hardFiltersSql } from '../listings/filters.js';
import { selectListings, toParent } from '../listings/repository.js';

export const RankedMatches = z
  .array(
    z.object({
      id: z.uuid(),
      similarity: z.number().nullable(),
      distanceKm: z.number().nullable(),
    }),
  )
  .max(LIMITS.searchResultLimit);
type Matches = z.infer<typeof RankedMatches>;

export function rankListings(
  db: Db,
  filters: SearchFilters,
  vector: number[] | null,
  model: string | null,
  words: string,
) {
  const near: RawBuilder<number | null> = filters.near
    ? distanceKmSql(filters.near)
    : sql`null::float8`;
  const cosine = vector
    ? sql<
        number | null
      >`case when l.embedding_model = ${model} then l.embedding <=> ${pgvector.toSql(vector)}::vector end`
    : null;
  const similarity: RawBuilder<number | null> = cosine ? sql`1 - (${cosine})` : sql`null::float8`;
  let query = db
    .selectFrom('listings as l')
    .select('l.id')
    .select([near.as('distanceKm'), similarity.as('similarity')])
    .where('l.status', '=', 'PUBLISHED');
  const hard = hardFiltersSql(filters);
  if (hard) query = query.where(hard);
  switch (filters.sort) {
    case 'PRICE_ASC':
      query = query.orderBy('l.rent_cents', 'asc');
      break;
    case 'PRICE_DESC':
      query = query.orderBy('l.rent_cents', 'desc');
      break;
    case 'DISTANCE':
      query = query.orderBy(near, 'asc');
      break;
    case 'NEWEST':
      query = query.orderBy('l.published_at', 'desc');
      break;
    case 'RELEVANCE':
    case null:
      if (cosine) query = query.orderBy(cosine, 'asc');
      if (words)
        query = query.orderBy(
          sql<number>`ts_rank_cd(l.search_tsv, websearch_to_tsquery('english', ${words}))`,
          'desc',
        );
      if (filters.near) query = query.orderBy(near, 'asc');
  }
  return query.orderBy('l.rent_cents', 'asc').orderBy('l.id').limit(LIMITS.searchResultLimit);
}

/** Re-check visibility and hard filters, and read availability live even on a cache hit. */
export async function loadHits(db: Db, matches: Matches, filters: SearchFilters, now: Date) {
  if (!matches.length) return [];
  let query = selectListings(db, now)
    .where('l.status', '=', 'PUBLISHED')
    .where(
      'l.id',
      'in',
      matches.map((m) => m.id),
    );
  const hard = hardFiltersSql(filters);
  if (hard) query = query.where(hard);
  const listings = new Map((await query.execute()).map((row) => [row.id, toParent(row)]));
  return matches.flatMap(({ id, similarity, distanceKm }) => {
    const listing = listings.get(id);
    return listing ? [{ listing, similarity, distanceKm }] : [];
  });
}
