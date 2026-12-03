/* eslint-disable */
import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type LandmarkId =
  | 'CONESTOGA_DOON'
  | 'DOWNTOWN_KITCHENER'
  | 'LAURIER'
  | 'UPTOWN_WATERLOO'
  | 'UWATERLOO';

export type Role =
  | 'LANDLORD'
  | 'TENANT';

export type ViewerFieldsFragment = { id: string, name: string, email: string, avatarUrl: string | null, role: Role | null, isDemo: boolean };

export type ViewerQueryVariables = Exact<{ [key: string]: never; }>;


export type ViewerQuery = { me: { id: string, name: string, email: string, avatarUrl: string | null, role: Role | null, isDemo: boolean } | null };

export type ChooseRoleMutationVariables = Exact<{
  role: Role;
}>;


export type ChooseRoleMutation = { chooseRole: { id: string, name: string, email: string, avatarUrl: string | null, role: Role | null, isDemo: boolean } };

export type SignOutMutationVariables = Exact<{ [key: string]: never; }>;


export type SignOutMutation = { signOut: boolean };

export type HomeNeighbourhoodsQueryVariables = Exact<{ [key: string]: never; }>;


export type HomeNeighbourhoodsQuery = { neighbourhoods: Array<{ id: string, name: string, city: string, distances: Array<{ km: number, walkMinutes: number, landmark: { id: LandmarkId } }> }> };

export type SignInOptionsQueryVariables = Exact<{ [key: string]: never; }>;


export type SignInOptionsQuery = { signInOptions: { google: boolean, devLogin: boolean } };

export class TypedDocumentString<TResult, TVariables>
  extends String
  implements DocumentTypeDecoration<TResult, TVariables>
{
  __apiType?: NonNullable<DocumentTypeDecoration<TResult, TVariables>['__apiType']>;
  private value: string;
  public __meta__?: Record<string, any> | undefined;

  constructor(value: string, __meta__?: Record<string, any> | undefined) {
    super(value);
    this.value = value;
    this.__meta__ = __meta__;
  }

  override toString(): string & DocumentTypeDecoration<TResult, TVariables> {
    return this.value;
  }
}
export const ViewerFieldsFragmentDoc = new TypedDocumentString(`
    fragment ViewerFields on Viewer {
  id
  name
  email
  avatarUrl
  role
  isDemo
}
    `, {"fragmentName":"ViewerFields"}) as unknown as TypedDocumentString<ViewerFieldsFragment, unknown>;
export const ViewerDocument = new TypedDocumentString(`
    query Viewer {
  me {
    ...ViewerFields
  }
}
    fragment ViewerFields on Viewer {
  id
  name
  email
  avatarUrl
  role
  isDemo
}`) as unknown as TypedDocumentString<ViewerQuery, ViewerQueryVariables>;
export const ChooseRoleDocument = new TypedDocumentString(`
    mutation ChooseRole($role: Role!) {
  chooseRole(role: $role) {
    ...ViewerFields
  }
}
    fragment ViewerFields on Viewer {
  id
  name
  email
  avatarUrl
  role
  isDemo
}`) as unknown as TypedDocumentString<ChooseRoleMutation, ChooseRoleMutationVariables>;
export const SignOutDocument = new TypedDocumentString(`
    mutation SignOut {
  signOut
}
    `) as unknown as TypedDocumentString<SignOutMutation, SignOutMutationVariables>;
export const HomeNeighbourhoodsDocument = new TypedDocumentString(`
    query HomeNeighbourhoods {
  neighbourhoods {
    id
    name
    city
    distances {
      km
      walkMinutes
      landmark {
        id
      }
    }
  }
}
    `) as unknown as TypedDocumentString<HomeNeighbourhoodsQuery, HomeNeighbourhoodsQueryVariables>;
export const SignInOptionsDocument = new TypedDocumentString(`
    query SignInOptions {
  signInOptions {
    google
    devLogin
  }
}
    `) as unknown as TypedDocumentString<SignInOptionsQuery, SignInOptionsQueryVariables>;