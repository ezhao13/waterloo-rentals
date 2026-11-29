import { LANDMARKS, NEIGHBOURHOODS } from '@wr/shared';

import { landmarkDistances } from '../../modules/geo/distances.js';
import { DateScalar, DateTimeScalar } from '../scalars.js';
import type { Resolvers } from '../generated/resolvers-types.js';

/**
 * Root resolvers stay thin: validate input, call a service, return rows. Type
 * resolvers map rows to the GraphQL shape and are where field visibility lives.
 */
export const resolvers: Resolvers = {
  Date: DateScalar,
  DateTime: DateTimeScalar,

  Query: {
    me: (_parent, _args, { viewer }) => viewer,
    landmarks: () => Object.values(LANDMARKS),
    neighbourhoods: () => [...NEIGHBOURHOODS],
  },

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
