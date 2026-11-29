import { BOOKING } from '@wr/shared';

import { pageTitle } from '../../lib/errors';
import styles from './about-page.module.css';

const TEST_CARDS = [
  { number: '4242 4242 4242 4242', outcome: 'Payment succeeds.' },
  {
    number: '4000 0025 0000 3155',
    outcome: 'Stripe asks you to approve the payment (3-D Secure), then it succeeds.',
  },
  { number: '4000 0000 0000 9995', outcome: 'Declined for insufficient funds.' },
] as const;

export function AboutPage() {
  return (
    <article className={styles.page}>
      <title>{pageTitle('About this demo')}</title>
      <header className={styles.header}>
        <h1 className={styles.title}>About this demo</h1>
        <p className={styles.lead}>
          Waterloo Rentals is a portfolio project, not a rental service. You can search, sign in,
          list a place and pay a deposit, but nothing here is a real offer and no real money moves.
        </p>
      </header>

      <section className={styles.section} aria-labelledby="real-heading">
        <h2 id="real-heading">What&rsquo;s real and what&rsquo;s made up</h2>
        <dl className={styles.facts}>
          <div>
            <dt>Real</dt>
            <dd>
              Neighbourhood names, campus locations and the distances between them. Google sign-in,
              Stripe Checkout and the AI search are the real services, running in test or demo
              configurations.
            </dd>
          </div>
          <div>
            <dt>Made up</dt>
            <dd>
              Every listing, landlord, price and street address. Floor plans are drawn by the site
              from each listing&rsquo;s room count; they aren&rsquo;t real layouts, and there are no
              photos.
            </dd>
          </div>
        </dl>
      </section>

      <section className={styles.section} aria-labelledby="test-cards">
        <h2 id="test-cards">Paying a deposit</h2>
        <p>
          Reserving a place holds its dates for {BOOKING.holdMinutes} minutes while you pay the
          deposit on Stripe&rsquo;s checkout page. Checkout runs in test mode, so only
          Stripe&rsquo;s test cards work. Use any future expiry date, any three-digit security code
          and any postal code.
        </p>
        <table className={styles.cards}>
          <caption className="visually-hidden">Stripe test card numbers</caption>
          <thead>
            <tr>
              <th scope="col">Card number</th>
              <th scope="col">What happens</th>
            </tr>
          </thead>
          <tbody>
            {TEST_CARDS.map((card) => (
              <tr key={card.number}>
                <td className="num">{card.number}</td>
                <td>{card.outcome}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          While your hold lasts, nobody else can reserve those dates. If a payment arrives after its
          hold has run out and someone else has booked the dates since, it&rsquo;s refunded
          automatically.
        </p>
      </section>

      <section className={styles.section} aria-labelledby="search-heading">
        <h2 id="search-heading">How search reads a sentence</h2>
        <ol className={styles.steps}>
          <li>
            Your words go to an OpenAI model that has to answer by calling one function whose
            arguments are search filters: bedrooms, a rent range, how close to which campus, a
            move-in date.
          </li>
          <li>
            The server checks those arguments against a strict schema and drops anything out of
            range. The model never writes the database query.
          </li>
          <li>
            The filters become a parameterised SQL query, and the matches are ranked by how close
            each description is in meaning to what you typed.
          </li>
          <li>
            If the AI is unavailable or you&rsquo;ve hit the search limit, a simpler built-in reader
            fills in the filters instead, and the results page says so.
          </li>
        </ol>
      </section>

      <section className={styles.section} aria-labelledby="account-heading">
        <h2 id="account-heading">Signing in</h2>
        <p>
          You sign in with Google. The site keeps your name, email address and profile photo to show
          who you are and to attach bookings to your account. The first time, you choose whether
          you&rsquo;re renting or letting a place; you can switch from your account page at any time
          to try the other side.
        </p>
      </section>

      <section className={styles.section} aria-labelledby="stack-heading">
        <h2 id="stack-heading">How it&rsquo;s built</h2>
        <p>
          React and TypeScript in the browser; a typed GraphQL API on Node.js; PostgreSQL with
          pgvector for listings and search; Redis for caching and rate limits; Stripe Checkout for
          deposits; the OpenAI API for reading search queries.
        </p>
      </section>
    </article>
  );
}
