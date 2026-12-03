import { LANDMARKS, type LandmarkId, type SearchFilters } from '@wr/shared';
import { sql, type RawBuilder, type SqlBool } from 'kysely';

/**
 * SQL for the structured search filters, shared by the public listing list and
 * (in M4) AI search. Every value is a bound parameter; the only things written
 * into the SQL text are column names and operators chosen here. Queries using
 * these fragments must select from `listings as l`.
 */

const col = (name: string) => sql.ref(`l.${name}`);

/** Great-circle km from the listing to a landmark; matches `haversineKm` in @wr/shared. */
export function distanceKmSql(near: LandmarkId): RawBuilder<number> {
  const { lat, lng } = LANDMARKS[near];
  return sql<number>`(2 * 6371 * asin(least(1, sqrt(
    power(sin(radians(${col('lat')} - ${lat}) / 2), 2)
    + cos(radians(${lat})) * cos(radians(${col('lat')}))
      * power(sin(radians(${col('lng')} - ${lng}) / 2), 2)
  ))))`;
}

/**
 * Full-text match of free text against title, description and street. The text
 * is a bound parameter parsed by `websearch_to_tsquery`, which accepts any input;
 * text with no searchable words (only stop words, say) matches everything
 * instead of nothing.
 */
export function keywordMatchSql(text: string): RawBuilder<SqlBool> {
  const query = sql`websearch_to_tsquery('english', ${text})`;
  return sql<SqlBool>`(numnode(${query}) = 0 or ${col('search_tsv')} @@ ${query})`;
}

/** The hard filters as one boolean expression, or null when nothing is constrained. */
export function hardFiltersSql(f: SearchFilters): RawBuilder<SqlBool> | null {
  const conditions: RawBuilder<SqlBool>[] = [];
  const add = (condition: RawBuilder<SqlBool>) => conditions.push(condition);

  if (f.minBedrooms !== null) add(sql`${col('bedrooms')} >= ${f.minBedrooms}`);
  if (f.maxBedrooms !== null) add(sql`${col('bedrooms')} <= ${f.maxBedrooms}`);
  if (f.minBathrooms !== null) add(sql`${col('bathrooms')} >= ${f.minBathrooms}`);
  if (f.minRentCents !== null) add(sql`${col('rent_cents')} >= ${f.minRentCents}`);
  if (f.maxRentCents !== null) add(sql`${col('rent_cents')} <= ${f.maxRentCents}`);
  if (f.type !== null) add(sql`${col('listing_type')} = ${f.type}`);
  if (f.furnished !== null) add(sql`${col('furnished')} = ${f.furnished}`);
  if (f.petsAllowed !== null) add(sql`${col('pets_allowed')} = ${f.petsAllowed}`);
  if (f.utilitiesIncluded !== null) {
    add(sql`${col('utilities_included')} = ${f.utilitiesIncluded}`);
  }
  if (f.parking !== null) add(sql`${col('parking')} = ${f.parking}`);
  if (f.inUnitLaundry !== null) {
    add(
      f.inUnitLaundry
        ? sql`${col('laundry')} = ${'IN_UNIT'}`
        : sql`${col('laundry')} <> ${'IN_UNIT'}`,
    );
  }
  if (f.leaseMonths !== null) add(sql`${col('lease_months')} = ${f.leaseMonths}`);
  if (f.moveInFrom !== null) add(sql`${col('available_from')} >= ${f.moveInFrom}`);
  if (f.moveInTo !== null) add(sql`${col('available_from')} <= ${f.moveInTo}`);
  if (f.near !== null && f.maxDistanceKm !== null) {
    add(sql`${distanceKmSql(f.near)} <= ${f.maxDistanceKm}`);
  }

  return conditions.length === 0 ? null : sql<SqlBool>`(${sql.join(conditions, sql` and `)})`;
}
