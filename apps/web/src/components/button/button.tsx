import { type ButtonHTMLAttributes, type MouseEvent } from 'react';
import { Link, type LinkProps } from 'react-router';

import { cx } from '../../lib/cx';
import styles from './button.module.css';

interface ButtonStyle {
  variant?: 'primary' | 'secondary' | 'quiet';
  size?: 'md' | 'lg';
}

function buttonClass({ variant = 'primary', size = 'md' }: ButtonStyle, extra?: string): string {
  return cx(styles.button, styles[variant], size === 'lg' && styles.large, extra);
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, ButtonStyle {
  /**
   * Busy: the button keeps focus and stays in the tab order (unlike `disabled`) but ignores
   * clicks, so a slow request can't be submitted twice.
   */
  pending?: boolean;
}

export function Button({
  variant,
  size,
  pending = false,
  className,
  type = 'button',
  onClick,
  children,
  ...rest
}: ButtonProps) {
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (pending) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  };
  return (
    <button
      {...rest}
      type={type}
      className={buttonClass({ variant, size }, className)}
      aria-disabled={pending || rest['aria-disabled']}
      data-pending={pending || undefined}
      onClick={handleClick}
    >
      {children}
    </button>
  );
}

export function ButtonLink({
  variant,
  size,
  className,
  ...rest
}: LinkProps & ButtonStyle & { className?: string }) {
  return <Link {...rest} className={buttonClass({ variant, size }, className)} />;
}
