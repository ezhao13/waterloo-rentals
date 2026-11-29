import { makeExecutableSchema } from '@graphql-tools/schema';
import type { GraphQLSchema } from 'graphql';

import { applyAuthDirectives } from './directives.js';
import { resolvers } from './resolvers/index.js';
import { typeDefs } from './typedefs.js';

export function buildSchema(): GraphQLSchema {
  return applyAuthDirectives(
    makeExecutableSchema({
      typeDefs,
      resolvers,
      resolverValidationOptions: { requireResolversToMatchSchema: 'error' },
    }),
  );
}
