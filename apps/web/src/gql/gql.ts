/* eslint-disable */
import * as types from './graphql';



/**
 * Map of all GraphQL operations in the project.
 *
 * This map has several performance disadvantages:
 * 1. It is not tree-shakeable, so it will include all operations in the project.
 * 2. It is not minifiable, so the string of a GraphQL query will be multiple times inside the bundle.
 * 3. It does not support dead code elimination, so it will add unused operations.
 *
 * Therefore it is highly recommended to use the babel or swc plugin for production.
 * Learn more about it here: https://the-guild.dev/graphql/codegen/plugins/presets/preset-client#reducing-bundle-size
 */
type Documents = {
    "\n  fragment ViewerFields on Viewer {\n    id\n    name\n    email\n    avatarUrl\n    role\n    isDemo\n  }\n": typeof types.ViewerFieldsFragmentDoc,
    "\n  query Viewer {\n    me {\n      ...ViewerFields\n    }\n  }\n": typeof types.ViewerDocument,
    "\n  mutation ChooseRole($role: Role!) {\n    chooseRole(role: $role) {\n      ...ViewerFields\n    }\n  }\n": typeof types.ChooseRoleDocument,
    "\n  mutation SignOut {\n    signOut\n  }\n": typeof types.SignOutDocument,
    "\n  query HomeNeighbourhoods {\n    neighbourhoods {\n      id\n      name\n      city\n      distances {\n        km\n        walkMinutes\n        landmark {\n          id\n        }\n      }\n    }\n  }\n": typeof types.HomeNeighbourhoodsDocument,
    "\n  query SignInOptions {\n    signInOptions {\n      google\n      devLogin\n    }\n  }\n": typeof types.SignInOptionsDocument,
};
const documents: Documents = {
    "\n  fragment ViewerFields on Viewer {\n    id\n    name\n    email\n    avatarUrl\n    role\n    isDemo\n  }\n": types.ViewerFieldsFragmentDoc,
    "\n  query Viewer {\n    me {\n      ...ViewerFields\n    }\n  }\n": types.ViewerDocument,
    "\n  mutation ChooseRole($role: Role!) {\n    chooseRole(role: $role) {\n      ...ViewerFields\n    }\n  }\n": types.ChooseRoleDocument,
    "\n  mutation SignOut {\n    signOut\n  }\n": types.SignOutDocument,
    "\n  query HomeNeighbourhoods {\n    neighbourhoods {\n      id\n      name\n      city\n      distances {\n        km\n        walkMinutes\n        landmark {\n          id\n        }\n      }\n    }\n  }\n": types.HomeNeighbourhoodsDocument,
    "\n  query SignInOptions {\n    signInOptions {\n      google\n      devLogin\n    }\n  }\n": types.SignInOptionsDocument,
};

/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment ViewerFields on Viewer {\n    id\n    name\n    email\n    avatarUrl\n    role\n    isDemo\n  }\n"): typeof import('./graphql').ViewerFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query Viewer {\n    me {\n      ...ViewerFields\n    }\n  }\n"): typeof import('./graphql').ViewerDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation ChooseRole($role: Role!) {\n    chooseRole(role: $role) {\n      ...ViewerFields\n    }\n  }\n"): typeof import('./graphql').ChooseRoleDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SignOut {\n    signOut\n  }\n"): typeof import('./graphql').SignOutDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query HomeNeighbourhoods {\n    neighbourhoods {\n      id\n      name\n      city\n      distances {\n        km\n        walkMinutes\n        landmark {\n          id\n        }\n      }\n    }\n  }\n"): typeof import('./graphql').HomeNeighbourhoodsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query SignInOptions {\n    signInOptions {\n      google\n      devLogin\n    }\n  }\n"): typeof import('./graphql').SignInOptionsDocument;


export function graphql(source: string) {
  return (documents as any)[source] ?? {};
}
