import { type RouteObject } from 'react-router';

import { AboutPage } from '../pages/about/about-page';
import { HomePage } from '../pages/home/home-page';
import { NotFoundPage } from '../pages/not-found/not-found-page';
import { Layout } from './layout';
import { RouteError } from './route-error';

export const routes: RouteObject[] = [
  {
    element: <Layout />,
    // Last resort if the shell itself fails to render.
    errorElement: <RouteError />,
    children: [
      {
        // Page errors render inside the shell, so navigation still works.
        errorElement: <RouteError />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'about', element: <AboutPage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
];
