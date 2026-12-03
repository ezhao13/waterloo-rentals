import type { CodegenConfig } from '@graphql-codegen/cli';

/**
 * `npm run codegen` — one schema source (apps/server/src/graphql/typedefs.ts),
 * three outputs. CI runs `npm run codegen:check` to fail on uncommitted drift.
 */
const config: CodegenConfig = {
  schema: 'apps/server/src/graphql/typedefs.ts',
  documents: ['apps/web/src/**/*.{ts,tsx}', '!apps/web/src/gql/**'],
  ignoreNoDocuments: true,
  generates: {
    // Human-readable contract, reviewed in PRs.
    'apps/server/schema.graphql': {
      plugins: ['schema-ast'],
      config: { includeDirectives: true },
    },
    // Resolver signatures; parents are database rows, not GraphQL shapes.
    'apps/server/src/graphql/generated/resolvers-types.ts': {
      plugins: ['typescript', 'typescript-resolvers'],
      config: {
        useTypeImports: true,
        enumsAsTypes: true,
        strictScalars: true,
        scalars: {
          ID: { input: 'string', output: 'string' },
          Date: { input: 'string', output: 'string' },
          DateTime: { input: 'Date', output: 'Date | string' },
        },
        contextType: '../context.js#GraphQLContext',
        mappers: {
          Viewer: '../../db/types.js#UserRow',
          Landlord: '../../modules/listings/types.js#LandlordParent',
          Listing: '../../modules/listings/types.js#ListingParent',
          Booking: '../../db/types.js#BookingRow',
          BookingParty: '../../db/types.js#UserRow',
          LandmarkInfo: '@wr/shared#Landmark as LandmarkRecord',
          Neighbourhood: '@wr/shared#Neighbourhood as NeighbourhoodRecord',
          SearchHit: '../../modules/search/types.js#SearchHitParent',
          SearchResult: '../../modules/search/types.js#SearchResultParent',
          CheckoutSession: '../../modules/bookings/types.js#CheckoutSessionParent',
        },
        avoidOptionals: { field: true, inputValue: false, object: false, defaultValue: false },
        resolverTypeWrapperSignature: 'Promise<T> | T',
      },
    },
    // Typed documents for the SPA (TypedDocumentString, no runtime AST).
    'apps/web/src/gql/': {
      preset: 'client',
      config: {
        documentMode: 'string',
        useTypeImports: true,
        enumsAsTypes: true,
        strictScalars: true,
        scalars: { ID: 'string', Date: 'string', DateTime: 'string' },
      },
      presetConfig: { fragmentMasking: false },
    },
  },
};

export default config;
