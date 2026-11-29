import { type CSSProperties } from 'react';

import { cx } from '../../lib/cx';
import styles from './skeleton.module.css';

/**
 * A grey bar standing in for text while it loads. Purely visual: wrap skeletons in an element
 * with `role="status"` and a visually hidden "Loading …" label.
 */
export function Skeleton({
  width = '100%',
  height,
  className,
}: {
  width?: CSSProperties['width'];
  height?: CSSProperties['height'];
  className?: string;
}) {
  return (
    <span aria-hidden="true" className={cx(styles.skeleton, className)} style={{ width, height }} />
  );
}
