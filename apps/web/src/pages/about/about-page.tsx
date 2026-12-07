import { BOOKING } from '@wr/shared';

import { pageTitle } from '../../lib/errors';
import styles from './about-page.module.css';

export function AboutPage() {
  return (
    <article className={styles.page}>
      <title>{pageTitle('About')}</title>
      <header className={styles.header}>
        <h1 className={styles.title}>About Waterloo Rentals</h1>
        <p className={styles.lead}>
          Student and co-op housing near the University of Waterloo and Laurier. Describe the place
          you need in your own words, compare places on the same terms, and reserve one by paying
          its deposit online.
        </p>
      </header>

      <section className={styles.section} aria-labelledby="reserving">
        <h2 id="reserving">Reserving a place</h2>
        <p>
          Reserving holds a place&rsquo;s lease term for {BOOKING.holdMinutes} minutes while you pay
          the deposit on Stripe&rsquo;s secure checkout page. While your hold lasts, nobody else can
          reserve that term. Once the payment goes through, the place is yours for the term and
          shows as reserved to everyone else.
        </p>
        <p>
          If a payment arrives after its hold has run out and someone else has reserved the term in
          the meantime, the deposit is refunded automatically. A deposit is never more than one
          month&rsquo;s rent.
        </p>
      </section>

      <section className={styles.section} aria-labelledby="floor-plans">
        <h2 id="floor-plans">Floor plans</h2>
        <p>
          Listings don&rsquo;t have photos. Instead, each one has a plan drawn from its rooms: the
          bedrooms, bathrooms, kitchen and living space it lists, laid out the way places around
          campus usually are. It shows what you get, not the exact layout, and it isn&rsquo;t to
          scale.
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

      <section className={styles.section} aria-labelledby="signing-in">
        <h2 id="signing-in">Signing in</h2>
        <p>
          You sign in with Google. The site keeps your name, email address and profile photo to show
          who you are and to attach bookings to your account. The first time, you choose whether
          you&rsquo;re renting or letting a place; you can switch from your account page at any
          time.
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
