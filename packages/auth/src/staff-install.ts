/**
 * The migrate-time half of the staff app-auth installation (`STAFF_AUTH_MODE=app-auth`, igs-pharma#254):
 * run by the worker's migrate entry as the administrative role, after the Drizzle migrations, like the
 * customer one (`customer-install.ts`). Imports neither Better Auth nor the kernel.
 *
 * 1. `CREATE SCHEMA staff_auth` (owned by the administrator), in every mode, so a later switch finds
 *    the tables ready.
 * 2. `@asafarim/app-auth`'s own migrations in it, through a connection whose `search_path` is that schema.
 * 3. The runtime grants (`renderStaffAuthGrantsScript`), after the tables exist.
 * 4. In `app-auth` mode only: copies every staff user of `identity.users` that is not deleted into
 *    `staff_auth.app_auth_users` with the SAME id and address (a suspended one disabled), and, for the
 *    users copied IN THIS RUN only, their Better Auth passkeys (same credential id and public key; the
 *    RP ID is the platform's host in both libraries), so nobody has to enrol again. A user already in
 *    `staff_auth` is never touched again: a passkey they removed there, or an owner's reset, is never
 *    undone by a later deploy. Better Auth's own rows stay as they are (switching back keeps working).
 *
 * Nothing here logs an address.
 */
import { createAdmin } from "@asafarim/app-auth/admin";
import { migrate } from "@asafarim/app-auth/migrations";
import { STAFF_AUTH_SCHEMA, renderStaffAuthGrantsScript } from "@igs/db/grants";
import pg from "pg";

import type { CustomerAuthConnection } from "./customer-install";

export { STAFF_AUTH_SCHEMA };

/** The connection settings `staffAuthPool` and `installStaffAppAuth` share. */
export type StaffAuthConnection = CustomerAuthConnection;

/** A `pg` pool whose every connection works in `staff_auth` only (`search_path`). */
export function staffAuthPool({ connectionString, ssl, max = 5 }: StaffAuthConnection): pg.Pool {
  const pool = new pg.Pool({
    connectionString,
    ssl,
    max,
    options: `-c search_path=${STAFF_AUTH_SCHEMA}`,
  });
  // an idle client that loses its connection must not crash the process; the next query reconnects
  pool.on("error", () => undefined);
  return pool;
}

/**
 * Step 4, as ONE statement (one snapshot, one implicit transaction). Better Auth stores the COSE public
 * key as base64 text and the transports comma-separated; app-auth wants the bytes and an array. The
 * address is spelled as app-auth spells it (NFC, lowercase).
 */
export const BACKFILL_STAFF_SQL = `
WITH copied AS (
  INSERT INTO ${STAFF_AUTH_SCHEMA}.app_auth_users (id, email, created_at, disabled_at)
  SELECT u.id,
         lower(normalize(u.email::text, NFC)),
         u.created_at,
         CASE WHEN u.status = 'active' THEN NULL ELSE now() END
  FROM identity.users u
  WHERE u.kind = 'staff' AND u.status <> 'deleted'
    AND length(u.email::text) BETWEEN 3 AND 254
  ON CONFLICT DO NOTHING
  RETURNING id
), keys AS (
  INSERT INTO ${STAFF_AUTH_SCHEMA}.app_auth_passkeys
    (user_id, credential_id, public_key, counter, transports, device_type, backed_up, name, created_at)
  SELECT p.user_id,
         p.credential_id,
         decode(rpad(translate(p.public_key, '-_', '+/'),
                     ((length(p.public_key) + 3) / 4) * 4, '='), 'base64'),
         greatest(p.counter, 0),
         coalesce(string_to_array(nullif(p.transports, ''), ','), '{}'),
         CASE WHEN p.device_type = 'multiDevice' THEN 'multiDevice' ELSE 'singleDevice' END,
         p.backed_up,
         coalesce(nullif(left(btrim(coalesce(p.name, '')), 60), ''), 'Passkey'),
         coalesce(p.created_at, now())
  FROM identity.passkeys p
  JOIN copied c ON c.id = p.user_id
  ON CONFLICT (credential_id) DO NOTHING
  RETURNING 1
)
SELECT (SELECT count(*) FROM copied)::int AS users, (SELECT count(*) FROM keys)::int AS passkeys`;

export interface StaffInstallResult {
  /** The package migrations applied by this run (empty when up to date). */
  readonly migrations: number[];
  /** Staff and passkeys copied by this run (`null` outside `app-auth` mode: no copy is made). */
  readonly copied: { readonly users: number; readonly passkeys: number } | null;
}

export async function installStaffAppAuth(
  connection: StaffAuthConnection & { readonly mode: "better-auth" | "app-auth" },
): Promise<StaffInstallResult> {
  const admin = new pg.Client({
    connectionString: connection.connectionString,
    ssl: connection.ssl,
  });
  await admin.connect();
  try {
    await admin.query(`CREATE SCHEMA IF NOT EXISTS ${STAFF_AUTH_SCHEMA}`);
  } finally {
    await admin.end();
  }
  const pool = staffAuthPool({ ...connection, max: 1 });
  try {
    const migrations = await migrate(pool);
    // one simple-protocol query: Postgres runs the whole script in one implicit transaction
    await pool.query(renderStaffAuthGrantsScript());
    let copied: StaffInstallResult["copied"] = null;
    if (connection.mode === "app-auth") {
      const { rows } = await pool.query<{ users: number; passkeys: number }>(BACKFILL_STAFF_SQL);
      copied = { users: rows[0]?.users ?? 0, passkeys: rows[0]?.passkeys ?? 0 };
    }
    return { migrations, copied };
  } finally {
    await pool.end();
  }
}

/**
 * The bootstrap CLI's half in `app-auth` mode (#254), after its kernel command (authorised and
 * audited): makes sure the staff member has their app-auth account (same id and address) and, for
 * `--reset-factors`, removes their app-auth passkeys, sessions and codes. They then set up a passkey
 * on the sign-in page with an e-mail code. Idempotent.
 */
export async function prepareStaffAppAuthAccount(
  connection: StaffAuthConnection,
  account: { readonly userId: string; readonly email: string; readonly reset: boolean },
): Promise<void> {
  const pool = staffAuthPool({ ...connection, max: 2 });
  try {
    const admin = createAdmin(pool);
    await admin.createUser({ email: account.email, id: account.userId });
    if (account.reset) await admin.resetUser(account.userId);
  } finally {
    await pool.end();
  }
}
