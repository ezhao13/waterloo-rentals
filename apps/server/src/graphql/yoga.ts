import { blockFieldSuggestionsPlugin } from '@escape.tech/graphql-armor-block-field-suggestions';
import { costLimitPlugin } from '@escape.tech/graphql-armor-cost-limit';
import { maxAliasesPlugin } from '@escape.tech/graphql-armor-max-aliases';
import { maxDepthPlugin } from '@escape.tech/graphql-armor-max-depth';
import { maxTokensPlugin } from '@escape.tech/graphql-armor-max-tokens';
import { useCSRFPrevention } from '@graphql-yoga/plugin-csrf-prevention';
import { useDisableIntrospection } from '@graphql-yoga/plugin-disable-introspection';
import type { Request, Response } from 'express';
import { GraphQLError } from 'graphql';
import { createYoga, useErrorHandler, type Plugin } from 'graphql-yoga';

import type { AppDeps } from '../deps.js';
import type { GraphQLContext } from './context.js';
import { buildSchema } from './schema.js';

export const GRAPHQL_PATH = '/api/graphql';
export const CSRF_HEADER = 'x-wr-csrf';

/** Query-shape limits. The deepest real query is ~7 levels; these are headroom only. */
export const GRAPHQL_LIMITS = { depth: 8, aliases: 15, tokens: 2_000, cost: 5_000 } as const;

interface ServerContext {
  req: Request;
  res: Response;
}

/**
 * graphql-armor ships its own (older) copy of @envelop/types, so TypeScript sees
 * its plugins as a different Plugin type. At runtime they are plain
 * onParse/onValidate hooks that Yoga runs as-is; app.int.test.ts proves the
 * limits are enforced.
 */
const armor = (plugin: unknown) => plugin as Plugin;

/** True for errors we did not throw on purpose (they get masked for the client). */
function isUnexpected(error: unknown): boolean {
  if (!(error instanceof GraphQLError)) return true;
  return error.originalError !== undefined && !(error.originalError instanceof GraphQLError);
}

export function createGraphQLHandler(deps: AppDeps) {
  const { config } = deps;
  const plugins: Plugin[] = [
    // Rejects requests a browser can send cross-site without a CORS preflight
    // (GET, form posts) unless they carry our custom header.
    useCSRFPrevention({ requestHeaders: [CSRF_HEADER] }),
    armor(maxDepthPlugin({ n: GRAPHQL_LIMITS.depth })),
    armor(maxAliasesPlugin({ n: GRAPHQL_LIMITS.aliases })),
    armor(maxTokensPlugin({ n: GRAPHQL_LIMITS.tokens })),
    armor(costLimitPlugin({ maxCost: GRAPHQL_LIMITS.cost })),
    useErrorHandler(({ errors, context }) => {
      const log = (context as Partial<GraphQLContext>).req?.log ?? deps.logger;
      for (const error of errors) {
        if (isUnexpected(error)) {
          log.error(
            { err: error instanceof GraphQLError ? error.originalError : error },
            'graphql error',
          );
        }
      }
    }),
  ];
  if (config.isProduction) {
    plugins.push(useDisableIntrospection(), armor(blockFieldSuggestionsPlugin()));
  }

  return createYoga<ServerContext, GraphQLContext>({
    schema: buildSchema(),
    graphqlEndpoint: GRAPHQL_PATH,
    graphiql: config.env === 'development',
    landingPage: false,
    logging: false,
    // Non-GraphQLErrors become "Unexpected error." (stack only in development).
    maskedErrors: { isDev: config.env === 'development' },
    plugins,
    context: ({ req, res }) => ({
      req,
      res,
      deps,
      requestId: typeof req.id === 'string' ? req.id : '',
      viewer: req.viewer,
      clientKey: req.clientKey,
    }),
  });
}
