import { ButtonLink } from '../../components/button/button';
import { MessagePage } from '../../components/message-page/message-page';

export function NotFoundPage() {
  return (
    <MessagePage
      title="Page not found"
      kicker={<span className="num">404</span>}
      heading={<>There&rsquo;s nothing at this address</>}
      action={<ButtonLink to="/">Go to search</ButtonLink>}
    >
      <p>The link may be mistyped, or the landlord may have taken the listing down.</p>
    </MessagePage>
  );
}
