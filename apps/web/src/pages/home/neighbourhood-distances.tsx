import { useQuery } from '@tanstack/react-query';

import { ErrorState } from '../../components/error-state/error-state';
import { Skeleton } from '../../components/skeleton/skeleton';
import { graphql } from '../../gql';
import { type HomeNeighbourhoodsQuery, type LandmarkId } from '../../gql/graphql';
import { cx } from '../../lib/cx';
import { execute } from '../../lib/graphql';
import styles from './neighbourhood-distances.module.css';

const HomeNeighbourhoods = graphql(`
  query HomeNeighbourhoods {
    neighbourhoods {
      id
      name
      city
      distances {
        km
        walkMinutes
        landmark {
          id
        }
      }
    }
  }
`);

type Neighbourhood = HomeNeighbourhoodsQuery['neighbourhoods'][number];
type Distance = Neighbourhood['distances'][number];

const COLUMNS: readonly { landmark: LandmarkId; label: string; wideOnly?: boolean }[] = [
  { landmark: 'UWATERLOO', label: 'UW' },
  { landmark: 'LAURIER', label: 'Laurier' },
  { landmark: 'UPTOWN_WATERLOO', label: 'Uptown', wideOnly: true },
];

/** Past an hour on foot, the exact walking time stops being useful. */
const WALKABLE_MINUTES = 60;
const KM = new Intl.NumberFormat('en-CA', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function distanceTo(row: Neighbourhood, landmark: LandmarkId): Distance | undefined {
  return row.distances.find((d) => d.landmark.id === landmark);
}

function byDistanceToUw(a: Neighbourhood, b: Neighbourhood): number {
  return (
    (distanceTo(a, 'UWATERLOO')?.km ?? Infinity) - (distanceTo(b, 'UWATERLOO')?.km ?? Infinity)
  );
}

export function NeighbourhoodDistances() {
  const query = useQuery({
    queryKey: ['neighbourhoods', 'distances'],
    queryFn: ({ signal }) => execute(HomeNeighbourhoods, undefined, { signal }),
    staleTime: Infinity,
  });

  return (
    <section className={styles.section} aria-labelledby="distances-heading">
      <div className={styles.intro}>
        <h2 id="distances-heading" className={styles.heading}>
          How far each neighbourhood is from campus
        </h2>
        <p className={styles.note}>
          Straight-line distance from the centre of each neighbourhood. Walking times assume an easy
          4.8&nbsp;km/h.
        </p>
      </div>

      {query.isPending ? (
        <TableSkeleton />
      ) : query.isError ? (
        <ErrorState
          title="The neighbourhood list didn’t load"
          error={query.error}
          onRetry={() => void query.refetch()}
          retrying={query.isRefetching}
        />
      ) : (
        <DistanceTable rows={[...query.data.neighbourhoods].sort(byDistanceToUw)} />
      )}
    </section>
  );
}

function DistanceTable({ rows }: { rows: Neighbourhood[] }) {
  return (
    <table className={styles.table} aria-labelledby="distances-heading">
      <thead>
        <tr>
          <th scope="col">Neighbourhood</th>
          {COLUMNS.map((column) => (
            <th
              key={column.landmark}
              scope="col"
              className={cx(styles.distance, column.wideOnly && styles.wideOnly)}
            >
              To {column.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id}>
            <th scope="row">
              <span className={styles.name}>{row.name}</span>
              <span className={styles.city}>{row.city}</span>
            </th>
            {COLUMNS.map((column) => {
              const distance = distanceTo(row, column.landmark);
              return (
                <td
                  key={column.landmark}
                  className={cx(styles.distance, column.wideOnly && styles.wideOnly)}
                >
                  {distance ? (
                    <>
                      <span className={cx('num', styles.km)}>{KM.format(distance.km)} km</span>
                      <span className={styles.walk}>
                        {distance.walkMinutes <= WALKABLE_MINUTES
                          ? `${distance.walkMinutes} min`
                          : `${WALKABLE_MINUTES}+ min`}
                        <span className={styles.walkSuffix}> walk</span>
                      </span>
                    </>
                  ) : (
                    '—'
                  )}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function TableSkeleton() {
  return (
    <div role="status" className={styles.skeleton}>
      <span className="visually-hidden">Loading neighbourhoods…</span>
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className={styles.skeletonRow}>
          <Skeleton width={i % 3 === 0 ? '9rem' : '7rem'} height="1.1rem" />
          <Skeleton width="4rem" />
          <Skeleton width="4rem" />
          <Skeleton width="4rem" />
        </div>
      ))}
    </div>
  );
}
