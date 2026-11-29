import { describeError } from '../../lib/errors';
import { Button } from '../button/button';
import styles from './error-state.module.css';

/** A failed load: what failed, why in plain words, and a retry when retrying can help. */
export function ErrorState({
  title,
  error,
  onRetry,
  retrying = false,
}: {
  title: string;
  error: unknown;
  onRetry?: () => void;
  retrying?: boolean;
}) {
  return (
    <div role="alert" className={styles.error}>
      <p className={styles.title}>{title}</p>
      <p className={styles.message}>{describeError(error)}</p>
      {onRetry ? (
        <Button variant="secondary" onClick={onRetry} pending={retrying}>
          {retrying ? 'Trying again…' : 'Try again'}
        </Button>
      ) : null}
    </div>
  );
}
