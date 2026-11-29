import { getDirective, MapperKind, mapSchema } from '@graphql-tools/utils';
import { defaultFieldResolver, type GraphQLSchema } from 'graphql';

import type { Role } from '@wr/shared';

import type { GraphQLContext } from './context.js';
import { forbidden, unauthenticated } from './errors.js';

/**
 * Wraps every field annotated with @auth so the role check runs before the
 * resolver. Object-level rules (own listing, own booking) live in the services;
 * this is the coarse gate every root field passes through.
 */
export function applyAuthDirectives(schema: GraphQLSchema): GraphQLSchema {
  return mapSchema(schema, {
    [MapperKind.OBJECT_FIELD]: (field) => {
      const auth = getDirective(schema, field, 'auth')?.[0] as { requires?: Role[] } | undefined;
      if (!auth) return field;
      const requires = auth.requires ?? [];
      const resolve = field.resolve ?? defaultFieldResolver;
      return {
        ...field,
        resolve(source, args, context: GraphQLContext, info) {
          const { viewer } = context;
          if (!viewer) throw unauthenticated();
          if (requires.length > 0) {
            if (!viewer.role)
              throw forbidden('Choose whether you are a tenant or a landlord first.');
            if (!requires.includes(viewer.role)) {
              throw forbidden(
                `Only ${requires.map((r) => r.toLowerCase()).join(' or ')}s can do this.`,
              );
            }
          }
          return resolve(source, args, context, info);
        },
      };
    },
  });
}

export interface RootFieldAccess {
  type: 'Query' | 'Mutation';
  field: string;
  access: 'public' | 'auth' | 'missing' | 'both';
  roles: Role[];
}

/** Lists every root field with its access rule (used by tests and docs). */
export function describeRootFieldAccess(schema: GraphQLSchema): RootFieldAccess[] {
  const out: RootFieldAccess[] = [];
  for (const type of [schema.getQueryType(), schema.getMutationType()]) {
    if (!type) continue;
    for (const field of Object.values(type.getFields())) {
      const isPublic = Boolean(getDirective(schema, field, 'public')?.length);
      const auth = getDirective(schema, field, 'auth')?.[0] as { requires?: Role[] } | undefined;
      out.push({
        type: type.name as 'Query' | 'Mutation',
        field: field.name,
        access: isPublic && auth ? 'both' : isPublic ? 'public' : auth ? 'auth' : 'missing',
        roles: auth?.requires ?? [],
      });
    }
  }
  return out;
}
