import { ButtonLink } from '../../components/button/button';
import { pageTitle } from '../../lib/errors';
import styles from './not-found-page.module.css';

export function NotFoundPage() {
  return (
    <section className={styles.page}>
      <title>{pageTitle('Page not found')}</title>
      <p className={styles.code}>
        <span className="num">404</span>
      </p>
      <h1 className={styles.heading}>There&rsquo;s nothing at this address</h1>
      <p className={styles.body}>
        The link may be mistyped, or the landlord may have taken the listing down.
      </p>
      <ButtonLink to="/">Go to search</ButtonLink>
    </section>
  );
}
