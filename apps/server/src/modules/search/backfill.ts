import pgvector from 'pgvector';

import type { Db } from '../../db/pool.js';
import { embeddingHash, listingEmbeddingText, type Embedder } from './embeddings.js';

export interface BackfillResult {
  embedded: number;
  upToDate: number;
}

/**
 * Embeds every listing whose text or model changed since it was last embedded
 * (or that never was). Safe to re-run: unchanged listings cost nothing. A
 * listing edited while this runs keeps the hash of the text that was embedded,
 * so the next run picks it up again.
 */
export async function backfillEmbeddings(
  db: Db,
  embedder: Embedder,
  { batchSize = 64, log = () => {} }: { batchSize?: number; log?: (message: string) => void } = {},
): Promise<BackfillResult> {
  const rows = await db
    .selectFrom('listings')
    .select([
      'id',
      'title',
      'description',
      'neighbourhood',
      'street',
      'embedding_model',
      'embedding_hash',
    ])
    .orderBy('id')
    .execute();

  const stale = rows
    .map((row) => {
      const text = listingEmbeddingText(row);
      return { id: row.id, text, hash: embeddingHash(text), row };
    })
    .filter(
      ({ hash, row }) => row.embedding_model !== embedder.model || row.embedding_hash !== hash,
    );

  for (let start = 0; start < stale.length; start += batchSize) {
    const batch = stale.slice(start, start + batchSize);
    const vectors = await embedder.embed(batch.map(({ text }) => text));
    if (vectors.length !== batch.length) {
      throw new Error(`asked for ${batch.length} embeddings, got ${vectors.length}`);
    }
    await db.transaction().execute(async (trx) => {
      for (const [i, { id, hash }] of batch.entries()) {
        const vector = vectors[i];
        if (!vector) throw new Error(`no embedding for listing ${id}`);
        await trx
          .updateTable('listings')
          .set({
            embedding: pgvector.toSql(vector),
            embedding_model: embedder.model,
            embedding_hash: hash,
          })
          .where('id', '=', id)
          .execute();
      }
    });
    log(`Embedded ${start + batch.length} of ${stale.length} listing(s).`);
  }
  return { embedded: stale.length, upToDate: rows.length - stale.length };
}
