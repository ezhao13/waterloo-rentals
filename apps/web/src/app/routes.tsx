import { type RouteObject } from 'react-router';
import { BookingPage, BookingsPage } from '../pages/bookings/booking-pages';

import { AboutPage } from '../pages/about/about-page';
import { AccountPage } from '../pages/account/account-page';
import { HomePage } from '../pages/home/home-page';
import { ListingPage } from '../pages/listing/listing-page';
import { NotFoundPage } from '../pages/not-found/not-found-page';
import { PrivacyPage } from '../pages/privacy/privacy-page';
import { SignInPage } from '../pages/sign-in/sign-in-page';
import { WelcomePage } from '../pages/welcome/welcome-page';
import { Layout } from './layout';
import { EditListingRoute, LandlordRoute, NewListingRoute } from './lazy-pages';
import { RequireViewer } from './require-viewer';
import { RouteError } from './route-error';
import { SIGNED_IN_ONLY } from './route-handles';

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
          { path: 'privacy', element: <PrivacyPage /> },
          { path: 'sign-in', element: <SignInPage /> },
          { path: 'listings/:id', element: <ListingPage /> },
          {
            // Signed in, any role (or none yet).
            element: <RequireViewer />,
            handle: SIGNED_IN_ONLY,
            children: [
              { path: 'welcome', element: <WelcomePage /> },
              { path: 'account', element: <AccountPage /> },
              { path: 'bookings/:id', element: <BookingPage /> },
            ],
          },
          {
            element: <RequireViewer requires="TENANT" />,
            handle: SIGNED_IN_ONLY,
            children: [{ path: 'bookings', element: <BookingsPage /> }],
          },
          {
            element: <RequireViewer requires="LANDLORD" />,
            handle: SIGNED_IN_ONLY,
            children: [
              { path: 'landlord/bookings', element: <BookingsPage received /> },
              {
                path: 'landlord',
                element: <LandlordRoute />,
              },
              {
                path: 'landlord/listings/new',
                element: <NewListingRoute />,
              },
              {
                path: 'landlord/listings/:id/edit',
                element: <EditListingRoute />,
              },
            ],
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
];
