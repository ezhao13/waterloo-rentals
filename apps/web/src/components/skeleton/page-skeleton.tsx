import { Skeleton } from './skeleton';
import styles from './skeleton.module.css';

/** Placeholder for a page whose access or data is still being checked. */
export function PageSkeleton({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className={styles.page}>
      <span className="visually-hidden">{label}</span>
      <Skeleton width="min(24rem, 80%)" height="2.5rem" />
      <Skeleton width="min(36rem, 100%)" height="1.25rem" />
      <Skeleton width="min(30rem, 90%)" height="1.25rem" />
    </div>
  );
}
