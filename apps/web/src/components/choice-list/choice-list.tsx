import { useId, type ReactNode, type Ref } from 'react';

import styles from './choice-list.module.css';

export interface Choice<T extends string> {
  value: T;
  label: string;
  description?: ReactNode;
}

/**
 * A radio group drawn as ruled rows: the whole row is the label, so it is an
 * easy target, and native radios keep keyboard behaviour (arrow keys move and
 * select) and screen-reader semantics intact.
 */
export function ChoiceList<T extends string>({
  legend,
  name,
  choices,
  value,
  onChange,
  error,
  firstInputRef,
  announceError = true,
}: {
  legend: ReactNode;
  name: string;
  choices: readonly Choice<T>[];
  value: T | null;
  onChange: (value: T) => void;
  error?: string | null;
  /** For moving focus to the group, e.g. after a failed submit. */
  firstInputRef?: Ref<HTMLInputElement>;
  /**
   * Speak the error as soon as it appears. Turn off in forms with an error summary, which
   * announces every problem at once; the message stays tied to the group either way.
   */
  announceError?: boolean;
}) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <fieldset
      className={styles.group}
      aria-describedby={error ? errorId : undefined}
      aria-invalid={error ? true : undefined}
    >
      <legend className={styles.legend}>{legend}</legend>
      {error ? (
        <p id={errorId} className={styles.error} role={announceError ? 'alert' : undefined}>
          {error}
        </p>
      ) : null}
      <ul className={styles.list}>
        {choices.map((choice, index) => {
          const inputId = `${id}-${choice.value}`;
          const labelId = `${inputId}-label`;
          const descriptionId = choice.description ? `${inputId}-description` : undefined;
          return (
            <li key={choice.value}>
              <label className={styles.choice} htmlFor={inputId}>
                <input
                  ref={index === 0 ? firstInputRef : undefined}
                  id={inputId}
                  className={styles.radio}
                  type="radio"
                  name={name}
                  value={choice.value}
                  checked={value === choice.value}
                  onChange={() => onChange(choice.value)}
                  // The row is the click target; the name is just the label, the rest describes.
                  aria-labelledby={labelId}
                  aria-describedby={descriptionId}
                />
                <span className={styles.text}>
                  <span id={labelId} className={styles.label}>
                    {choice.label}
                  </span>
                  {choice.description ? (
                    <span id={descriptionId} className={styles.description}>
                      {choice.description}
                    </span>
                  ) : null}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
