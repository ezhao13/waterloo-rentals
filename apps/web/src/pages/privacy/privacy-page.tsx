import { pageTitle } from '../../lib/errors';
import styles from '../about/about-page.module.css';

export const PRIVACY_CONTACT = 'evanzhao.work1@gmail.com';
const UPDATED = '12 December 2026';

function Contact() {
  return <a href={`mailto:${PRIVACY_CONTACT}`}>{PRIVACY_CONTACT}</a>;
}

export function PrivacyPage() {
  return (
    <article className={styles.page}>
      <title>{pageTitle('Privacy')}</title>
      <header className={styles.header}>
        <h1 className={styles.title}>Privacy policy</h1>
        <p className={styles.lead}>
          What Waterloo Rentals keeps about you, why, who else handles it, and how to have it
          removed. Last updated {UPDATED}.
        </p>
      </header>

      <section className={styles.section} aria-labelledby="privacy-collect">
        <h2 id="privacy-collect">What the site keeps</h2>
        <ul className={styles.steps}>
          <li>
            <strong>Your Google account details.</strong> When you sign in with Google, the site
            receives your name, email address, profile photo and Google account ID, and nothing
            else. It also stores whether you&rsquo;re renting or letting a place.
          </li>
          <li>
            <strong>Your sign-in session.</strong> One cookie keeps you signed in until 30 days
            after your last visit. A second, short-lived cookie protects the sign-in step itself.
            There are no advertising or analytics cookies.
          </li>
          <li>
            <strong>Bookings.</strong> The place, your lease dates, the deposit and the booking
            status, together with Stripe&rsquo;s reference numbers for the payment. The landlord of
            that place sees your name and the booking.
          </li>
          <li>
            <strong>Listings you publish.</strong> Everything in a published listing is public,
            including the street, and so are your name and Google profile photo, shown as the person
            listing it. The map pin is placed near the neighbourhood, never at the address.
          </li>
          <li>
            <strong>Your connection.</strong> To limit sign-in and search attempts, the site keeps a
            one-way scrambled form of your IP address for up to a day. The address itself is not
            stored.
          </li>
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="privacy-use">
        <h2 id="privacy-use">How it&rsquo;s used</h2>
        <p>
          Only to run the site: to show who&rsquo;s signed in, attach bookings to the right account,
          show landlords who reserved their place, and keep the service from being abused. Nothing
          is sold, and nothing is used for advertising.
        </p>
      </section>

      <section className={styles.section} aria-labelledby="privacy-providers">
        <h2 id="privacy-providers">Who else handles it</h2>
        <ul className={styles.steps}>
          <li>
            <strong>Stripe</strong> takes deposit payments on its own checkout page. Card details go
            to Stripe and never reach this site.
          </li>
          <li>
            <strong>Google</strong> handles sign-in.
          </li>
          <li>
            <strong>Vercel</strong> hosts the site, <strong>Neon</strong> stores the database and{' '}
            <strong>Upstash</strong> runs the short-lived cache. Data is held in the United States
            and Canada.
          </li>
          <li>
            <strong>OpenAI</strong> may receive the text of a search to turn it into filters. Search
            text is not linked to your account.
          </li>
          <li>
            <strong>OpenStreetMap</strong> supplies the map images, so your browser requests them
            directly from it.
          </li>
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="privacy-keep">
        <h2 id="privacy-keep">How long it&rsquo;s kept, and your choices</h2>
        <p>
          Your account and bookings are kept while your account exists. Signing out ends your
          session at once. To see what the site holds about you, correct it or delete your account,
          email <Contact />. Deleting an account removes your profile and sessions. Records of paid
          deposits may be kept where they are needed for refunds or accounting, and Stripe keeps its
          own payment records.
        </p>
      </section>

      <section className={styles.section} aria-labelledby="privacy-contact">
        <h2 id="privacy-contact">Contact</h2>
        <p>
          Questions about this policy or your data: <Contact />. If the policy changes, this page
          will show the new date.
        </p>
      </section>
    </article>
  );
}
