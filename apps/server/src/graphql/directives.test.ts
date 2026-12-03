import { getNamedType, isInterfaceType, isObjectType } from 'graphql';
import { describe, expect, it } from 'vitest';

import { ACCESS_POLICY } from '../../test/access-policy.js';
import { describeRootFieldAccess } from './directives.js';
import { buildSchema } from './schema.js';

const access = describeRootFieldAccess(buildSchema());

describe('root field access rules', () => {
  it('declares exactly one of @public or @auth on every Query and Mutation field', () => {
    const offenders = access.filter((f) => f.access === 'missing' || f.access === 'both');
    expect(offenders).toEqual([]);
  });

  it('matches the reviewed access table (change ACCESS_POLICY deliberately with the API)', () => {
    const table = Object.fromEntries(
      access.map((f) => [
        `${f.type}.${f.field}`,
        f.access === 'auth' ? (f.roles.length ? [...f.roles].sort() : 'signed-in') : f.access,
      ]),
    );
    expect(table).toEqual(ACCESS_POLICY);
  });
});

describe('email addresses', () => {
  const schema = buildSchema();
  const fields = Object.values(schema.getTypeMap())
    .filter((type) => !type.name.startsWith('__'))
    .filter((type) => isObjectType(type) || isInterfaceType(type))
    .flatMap((type) =>
      Object.values(type.getFields()).map((field) => ({
        path: `${type.name}.${field.name}`,
        name: field.name,
        returns: getNamedType(field.type).name,
      })),
    );

  it('are a field of Viewer and of no other type', () => {
    expect(fields.filter((f) => /e-?mail/i.test(f.name)).map((f) => f.path)).toEqual([
      'Viewer.email',
    ]);
  });

  it('are reachable only through the signed-in user’s own Viewer', () => {
    // A listing's landlord or a booking's tenant typed as Viewer would publish their email.
    expect(
      fields
        .filter((f) => f.returns === 'Viewer')
        .map((f) => f.path)
        .sort(),
    ).toEqual(['Mutation.chooseRole', 'Query.me']);
  });
});
