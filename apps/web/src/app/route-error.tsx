import { isRouteErrorResponse, useRouteError } from 'react-router';

import { Button } from '../components/button/button';
import { pageTitle } from '../lib/errors';
import { NotFoundPage } from '../pages/not-found/not-found-page';
import styles from '../pages/not-found/not-found-page.module.css';

export function RouteError() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />;

  return (
    <section className={styles.page}>
      <title>{pageTitle('Something went wrong')}</title>
      <h1 className={styles.heading}>Something went wrong on this page</h1>
      <p className={styles.body}>
        The page hit an error it couldn&rsquo;t recover from. Reloading usually fixes it. If it
        keeps happening, the problem is on our side, not yours.
      </p>
      <Button onClick={() => window.location.reload()}>Reload the page</Button>
    </section>
  );
}
