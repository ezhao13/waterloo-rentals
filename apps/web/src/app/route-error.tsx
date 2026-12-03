import { isRouteErrorResponse, useRouteError } from 'react-router';

import { Button } from '../components/button/button';
import { MessagePage } from '../components/message-page/message-page';
import { NotFoundPage } from '../pages/not-found/not-found-page';

export function RouteError() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />;

  return (
    <MessagePage
      title="Something went wrong"
      heading="Something went wrong on this page"
      action={<Button onClick={() => window.location.reload()}>Reload the page</Button>}
    >
      <p>
        The page hit an error it couldn&rsquo;t recover from. Reloading usually fixes it. If it
        keeps happening, the problem is on our side, not yours.
      </p>
    </MessagePage>
  );
}
