import { LANDMARKS, NEIGHBOURHOODS } from '@wr/shared';

import { clearedCookie, setCookie } from '../../auth/cookies.js';
import { revokeSession } from '../../auth/sessions.js';
import { landmarkDistances } from '../../modules/geo/distances.js';
import { searchRentals } from '../../modules/search/service.js';
import { setUserRole } from '../../modules/users/users.js';
import { unauthenticated } from '../errors.js';
import type { Resolvers } from '../generated/resolvers-types.js';
import { DateScalar, DateTimeScalar } from '../scalars.js';
import { Landlord, Listing, listingMutations, listingQueries } from './listings.js';
import { Booking, bookingMutations, bookingQueries } from './bookings.js';
import { requireViewer } from './viewer.js';

/**
 * Root resolvers stay thin: validate input, call a service, return rows. Type
 * resolvers map rows to the GraphQL shape and are where field visibility lives.
 */
export const resolvers: Resolvers = {
  Date: DateScalar,
  DateTime: DateTimeScalar,

  Query: {
    me: (_parent, _args, { viewer }) => viewer,
    signInOptions: (_parent, _args, { deps }) => ({
      google: deps.config.google !== null,
      devLogin: deps.config.devLoginEnabled,
    }),
    landmarks: () => Object.values(LANDMARKS),
    neighbourhoods: () => [...NEIGHBOURHOODS],
    ...listingQueries,
    ...bookingQueries,
    search: (_parent, args, { deps, clientKey }) => searchRentals(deps, clientKey, args),
  },

  Mutation: {
    chooseRole: async (_parent, { role }, context) => {
      const viewer = requireViewer(context);
      // Authorization reads the role from the database on every request, so the
      // switch applies to the very next one. Bookings and listings are untouched.
      const updated = await setUserRole(context.deps.db, viewer.id, role);
      if (!updated) throw unauthenticated();
      return updated;
    },

    signOut: async (_parent, _args, context) => {
      requireViewer(context);
      const { config, db } = context.deps;
      if (context.sessionId) await revokeSession(db, context.sessionId);
      setCookie(
        context.res,
        config.session.cookieName,
        clearedCookie(config, config.session.cookieName),
      );
      return true;
    },

    ...listingMutations,
    ...bookingMutations,
  },

  Listing,
  Landlord,
  Booking,

  Viewer: {
    avatarUrl: (user) => user.avatar_url,
    isDemo: (user) => user.is_demo,
  },

  LandmarkInfo: {
    location: (landmark) => ({ lat: landmark.lat, lng: landmark.lng }),
  },

  Neighbourhood: {
    centre: (neighbourhood) => ({ lat: neighbourhood.lat, lng: neighbourhood.lng }),
    distances: (neighbourhood) => landmarkDistances(neighbourhood),
  },
};
