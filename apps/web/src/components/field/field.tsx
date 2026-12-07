import {
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

import { cx } from '../../lib/cx';
import styles from './field.module.css';

/*
 * Form fields: a label, an optional hint, an optional error and the control, wired together
 * (label `for`, `aria-describedby` = hint + error, `aria-invalid`). The order follows the GOV.UK
 * pattern: hint and error sit between the label and the control, so they are seen before typing
 * and read with the control. Pass `id` when something else (an error summary) links to it.
 */

interface FieldText {
  label: ReactNode;
  /** Help shown under the label and read with the control. */
  hint?: ReactNode;
  /** What's wrong, in words; also marks the control invalid. */
  error?: string | null;
  /** Caps the control's width for short answers; the field itself still spans its column. */
  width?: 'short' | 'medium';
  /** Class for the wrapper. */
  className?: string;
}

function joinIds(...ids: (string | null | undefined)[]): string | undefined {
  return ids.filter(Boolean).join(' ') || undefined;
}

function useFieldIds(id: string | undefined, hint: ReactNode, error: string | null | undefined) {
  const generated = useId();
  const controlId = id ?? generated;
  return {
    controlId,
    hintId: hint ? `${controlId}-hint` : undefined,
    errorId: error ? `${controlId}-error` : undefined,
  };
}

function Hint({ id, children }: { id: string | undefined; children: ReactNode }) {
  return id ? (
    <p id={id} className={styles.hint}>
      {children}
    </p>
  ) : null;
}

function ErrorText({ id, children }: { id: string | undefined; children: ReactNode }) {
  return id ? (
    <p id={id} className={styles.error}>
      <span className="visually-hidden">Error:</span> {children}
    </p>
  ) : null;
}

const WIDTHS = { short: styles.short, medium: styles.medium } as const;

function Shell({
  controlId,
  hintId,
  errorId,
  label,
  hint,
  error,
  className,
  children,
}: {
  controlId: string;
  hintId: string | undefined;
  errorId: string | undefined;
  label: ReactNode;
  hint: ReactNode;
  error: string | null | undefined;
  className: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className={cx(styles.field, error && styles.invalid, className)} data-field="">
      <label htmlFor={controlId} className={styles.label}>
        {label}
      </label>
      <Hint id={hintId}>{hint}</Hint>
      <ErrorText id={errorId}>{error}</ErrorText>
      {children}
    </div>
  );
}

/** A one-line text input. `prefix` (e.g. "$") is drawn in front of it and hidden from screen readers. */
export function TextField({
  label,
  hint,
  error,
  width,
  className,
  id,
  prefix,
  type = 'text',
  ref,
  'aria-describedby': describedBy,
  ...input
}: FieldText &
  Omit<InputHTMLAttributes<HTMLInputElement>, 'prefix' | 'width'> & {
    prefix?: string;
    ref?: Ref<HTMLInputElement>;
  }) {
  const ids = useFieldIds(id, hint, error);
  const control = (
    <input
      {...input}
      ref={ref}
      id={ids.controlId}
      type={type}
      className={cx(styles.control, !prefix && width && WIDTHS[width])}
      aria-invalid={error ? true : undefined}
      aria-describedby={joinIds(ids.hintId, ids.errorId, describedBy)}
    />
  );
  return (
    <Shell {...ids} label={label} hint={hint} error={error} className={className}>
      {prefix ? (
        <div className={cx(styles.affixed, width && WIDTHS[width])}>
          <span className={styles.prefix} aria-hidden="true">
            {prefix}
          </span>
          {control}
        </div>
      ) : (
        control
      )}
    </Shell>
  );
}

/**
 * A multi-line text input. With `countLimit`, a running count shows under it ("120 of 4,000
 * characters", then "12 characters too many"); typing past the limit is allowed, so nothing is
 * cut off silently, and the form's validation reports it. Screen readers hear the count when
 * typing pauses rather than on every keystroke.
 */
export function TextArea({
  label,
  hint,
  error,
  width,
  className,
  id,
  countLimit,
  value,
  ref,
  'aria-describedby': describedBy,
  ...textarea
}: FieldText &
  Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'width'> & {
    value: string;
    countLimit?: number;
    ref?: Ref<HTMLTextAreaElement>;
  }) {
  const ids = useFieldIds(id, hint, error);
  return (
    <Shell {...ids} label={label} hint={hint} error={error} className={className}>
      <textarea
        {...textarea}
        ref={ref}
        id={ids.controlId}
        value={value}
        className={cx(styles.control, styles.textarea, width && WIDTHS[width])}
        aria-invalid={error ? true : undefined}
        aria-describedby={joinIds(ids.hintId, ids.errorId, describedBy)}
      />
      {countLimit ? <CharacterCount length={value.length} limit={countLimit} /> : null}
    </Shell>
  );
}

const COUNT = new Intl.NumberFormat('en-CA');

function countText(length: number, limit: number): string {
  if (length > limit) {
    const over = length - limit;
    return `${COUNT.format(over)} character${over === 1 ? '' : 's'} too many`;
  }
  return `${COUNT.format(length)} of ${COUNT.format(limit)} characters`;
}

/** How long to wait after the last keystroke before telling screen readers the count. */
const ANNOUNCE_AFTER_MS = 1000;

function CharacterCount({ length, limit }: { length: number; limit: number }) {
  const text = countText(length, limit);
  const initial = useRef(text);
  const [spoken, setSpoken] = useState('');

  useEffect(() => {
    // Nothing to say until the user has typed something.
    if (text === initial.current) return;
    const timer = setTimeout(() => setSpoken(text), ANNOUNCE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [text]);

  return (
    <>
      <p className={cx(styles.count, length > limit && styles.countOver)} aria-hidden="true">
        {text}
      </p>
      <p role="status" className="visually-hidden">
        {spoken}
      </p>
    </>
  );
}

/** A native select. `placeholder` adds a first, empty option ("Choose…"). */
export function SelectField({
  label,
  hint,
  error,
  width,
  className,
  id,
  placeholder,
  children,
  ref,
  'aria-describedby': describedBy,
  ...select
}: FieldText &
  Omit<SelectHTMLAttributes<HTMLSelectElement>, 'width'> & {
    placeholder?: string;
    ref?: Ref<HTMLSelectElement>;
  }) {
  const ids = useFieldIds(id, hint, error);
  return (
    <Shell {...ids} label={label} hint={hint} error={error} className={className}>
      <div className={cx(styles.selectWrap, width && WIDTHS[width])}>
        <select
          {...select}
          ref={ref}
          id={ids.controlId}
          className={cx(styles.control, styles.select)}
          aria-invalid={error ? true : undefined}
          aria-describedby={joinIds(ids.hintId, ids.errorId, describedBy)}
        >
          {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
          {children}
        </select>
      </div>
    </Shell>
  );
}

/** A checkbox with its label beside it; the whole label is a click target. */
export function CheckboxField({
  label,
  hint,
  error,
  className,
  id,
  ref,
  'aria-describedby': describedBy,
  ...input
}: Omit<FieldText, 'width'> &
  Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'width'> & {
    ref?: Ref<HTMLInputElement>;
  }) {
  const ids = useFieldIds(id, hint, error);
  return (
    <div className={cx(styles.checkbox, error && styles.invalid, className)} data-field="">
      <input
        {...input}
        ref={ref}
        id={ids.controlId}
        type="checkbox"
        className={styles.box}
        aria-invalid={error ? true : undefined}
        aria-describedby={joinIds(ids.hintId, ids.errorId, describedBy)}
      />
      <div className={styles.checkboxText}>
        <label htmlFor={ids.controlId} className={styles.checkboxLabel}>
          {label}
        </label>
        <Hint id={ids.hintId}>{hint}</Hint>
        <ErrorText id={ids.errorId}>{error}</ErrorText>
      </div>
    </div>
  );
}
