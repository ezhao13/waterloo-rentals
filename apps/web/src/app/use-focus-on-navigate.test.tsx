import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect, useState } from 'react';
import { Link, type RouteObject } from 'react-router';
import { describe, expect, it } from 'vitest';

import { stubApi } from '../test/api';
import { renderRoute } from '../test/render';
import { Layout } from './layout';

/** A page whose heading arrives a moment after it mounts, like a lazy or loading page. */
function SlowPage() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 30);
    return () => clearTimeout(timer);
  }, []);
  return ready ? <h1>Slow page</h1> : <p>Loading…</p>;
}

const routes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      {
        index: true,
        element: (
          <>
            <h1>Start</h1>
            <Link to="/slow">Open the slow page</Link>
          </>
        ),
      },
      { path: 'slow', element: <SlowPage /> },
    ],
  },
];

describe('focus after navigation', () => {
  it('waits on <main> for a heading that appears late, then moves to it', async () => {
    const user = userEvent.setup();
    stubApi();
    renderRoute('/', { routes });

    await user.click(screen.getByRole('link', { name: 'Open the slow page' }));
    expect(screen.getByRole('main')).toHaveFocus();

    const heading = await screen.findByRole('heading', { level: 1, name: 'Slow page' });
    await waitFor(() => expect(heading).toHaveFocus());
  });

  it('leaves focus alone if the user moved on before the heading appeared', async () => {
    const user = userEvent.setup();
    stubApi();
    renderRoute('/', { routes });

    await user.click(screen.getByRole('link', { name: 'Open the slow page' }));
    await user.tab();
    const movedTo = document.activeElement;
    expect(movedTo).not.toBe(screen.getByRole('main'));

    await screen.findByRole('heading', { level: 1, name: 'Slow page' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(document.activeElement).toBe(movedTo);
  });
});
