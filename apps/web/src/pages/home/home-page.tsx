import { pageTitle } from '../../lib/errors';
import styles from './home-page.module.css';
import { NeighbourhoodDistances } from './neighbourhood-distances';
import { NewestListings } from './newest-listings';

export function HomePage() {
  return (
    <>
      <title>{pageTitle()}</title>
      <header className={styles.masthead}>
        <h1 className={styles.headline}>
          Rooms, apartments and houses to rent near UW and Laurier
        </h1>
        <p className={styles.lead}>
          Student and co-op housing across Waterloo and Kitchener, let for terms of four, eight or
          twelve months.
        </p>
      </header>
      <div className={styles.sections}>
        <NewestListings />
        <NeighbourhoodDistances />
      </div>
    </>
  );
}
