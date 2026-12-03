import { type FormEvent, useRef, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router';

import { type Role, safeReturnTo } from '@wr/shared';

import { Button } from '../../components/button/button';
import { type Choice, ChoiceList } from '../../components/choice-list/choice-list';
import { Notice } from '../../components/notice/notice';
import { describeError, pageTitle } from '../../lib/errors';
import { firstName, useChooseRole, useSignedInViewer } from '../../lib/viewer';
import styles from './welcome-page.module.css';

const ROLE_CHOICES: readonly Choice<Role>[] = [
  {
    value: 'TENANT',
    label: 'I’m looking for a place',
    description: 'Search listings, reserve a place and pay its deposit, and follow your bookings.',
  },
  {
    value: 'LANDLORD',
    label: 'I’m letting a place',
    description:
      'List places, publish or pause them, and see who has reserved and whether the deposit is paid.',
  },
];

/** First sign-in: the one question (renting or letting), then on to where they were going. */
export function WelcomePage() {
  const viewer = useSignedInViewer();
  const [params] = useSearchParams();
  const returnTo = safeReturnTo(params.get('returnTo'));
  const chooseRole = useChooseRole();
  const [choice, setChoice] = useState<Role | null>(null);
  const [missing, setMissing] = useState(false);
  const firstChoice = useRef<HTMLInputElement>(null);

  // Answered already, or just now: the saved role is in the viewer.
  if (viewer.role) return <Navigate to={returnTo} replace />;

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!choice) {
      setMissing(true);
      firstChoice.current?.focus();
      return;
    }
    chooseRole.mutate(choice);
  };

  return (
    <div className={styles.page}>
      <title>{pageTitle('Welcome')}</title>
      <header className={styles.header}>
        <h1 className={styles.title}>Welcome, {firstName(viewer.name)}</h1>
        <p className={styles.lead}>
          One question before you start. It&rsquo;s a demo, so you can switch later from your
          account page and try the other side.
        </p>
      </header>

      <form className={styles.form} onSubmit={onSubmit} noValidate>
        <ChoiceList
          legend="How will you use Waterloo Rentals?"
          name="role"
          choices={ROLE_CHOICES}
          value={choice}
          onChange={(value) => {
            setChoice(value);
            setMissing(false);
          }}
          error={missing ? 'Choose one to continue.' : null}
          firstInputRef={firstChoice}
        />
        {chooseRole.isError ? (
          <Notice tone="error" role="alert" title="Your answer wasn’t saved">
            <p>{describeError(chooseRole.error)}</p>
          </Notice>
        ) : null}
        <Button type="submit" size="lg" pending={chooseRole.isPending} className={styles.submit}>
          {chooseRole.isPending ? 'Saving…' : 'Continue'}
        </Button>
      </form>
    </div>
  );
}
