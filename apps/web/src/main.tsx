import '@fontsource-variable/newsreader/opsz.css';
import '@fontsource-variable/public-sans/wght.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './styles/global.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
// The DOM build wires up react-dom's flushSync, for navigate(…, { flushSync: true }).
import { RouterProvider } from 'react-router/dom';

import { Providers } from './app/providers';
import { routes } from './app/routes';
import { reloadOnStaleBuild } from './app/stale-build-reload';

reloadOnStaleBuild({
  target: window,
  storage: () => window.sessionStorage,
  reload: () => window.location.reload(),
  now: () => Date.now(),
});

const router = createBrowserRouter(routes);

const container = document.getElementById('root');
if (!container) throw new Error('index.html is missing #root');

createRoot(container).render(
  <StrictMode>
    <Providers>
      <RouterProvider router={router} />
    </Providers>
  </StrictMode>,
);
