import type { Role } from '@wr/shared';

import type { Db } from '../../db/pool.js';
import type { UserRow } from '../../db/types.js';

export interface GoogleProfile {
  /** Google's stable account id (the ID token's `sub`). */
  sub: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}

/**
 * First sign-in creates the user; later ones refresh the name, email and picture
 * from Google. Accounts are matched on `sub`, never on email: emails can change
 * hands, a Google account id cannot.
 */
export async function upsertGoogleUser(db: Db, profile: GoogleProfile): Promise<UserRow> {
  return db
    .insertInto('users')
    .values({
      google_sub: profile.sub,
      email: profile.email,
      name: profile.name,
      avatar_url: profile.avatarUrl,
    })
    .onConflict((oc) =>
      oc.column('google_sub').doUpdateSet((eb) => ({
        email: eb.ref('excluded.email'),
        name: eb.ref('excluded.name'),
        avatar_url: eb.ref('excluded.avatar_url'),
      })),
    )
    .returningAll()
    .executeTakeFirstOrThrow();
}

/** Returns the updated user, or undefined if the user no longer exists. */
export async function setUserRole(
  db: Db,
  userId: string,
  role: Role,
): Promise<UserRow | undefined> {
  return db
    .updateTable('users')
    .set({ role })
    .where('id', '=', userId)
    .returningAll()
    .executeTakeFirst();
}

/**
 * Demo accounts made by the developer sign-in live on a reserved domain (RFC 2606
 * `.test`), so no Google account can ever share an email with one.
 */
export const DEV_EMAIL_DOMAIN = 'dev.waterloo-rentals.test';

const ROLE_NAMES: Record<Role, string> = { TENANT: 'Local Tenant', LANDLORD: 'Local Landlord' };

/**
 * Finds or creates the demo account for `handle` and gives it exactly `role`
 * (null sends it through role choice again). Never touches a Google account.
 */
export async function upsertDevUser(
  db: Db,
  input: { handle: string; role: Role | null },
): Promise<UserRow | undefined> {
  const name = input.role ? ROLE_NAMES[input.role] : 'Local User';
  return db
    .insertInto('users')
    .values({
      email: `${input.handle}@${DEV_EMAIL_DOMAIN}`,
      name,
      role: input.role,
      is_demo: true,
      google_sub: null,
    })
    .onConflict((oc) =>
      oc
        .column('email')
        .doUpdateSet({ role: input.role, name })
        .where('users.is_demo', '=', true)
        .where('users.google_sub', 'is', null),
    )
    .returningAll()
    .executeTakeFirst();
}
