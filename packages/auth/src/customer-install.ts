/**
 * The migrate-time half of the customer app-auth installation (`CUSTOMER_AUTH_MODE=app-auth`): run by
 * the worker's migrate entry as the administrative role, after the Drizzle migrations, like the
 * pg-boss install. Imports neither Better Auth nor the kernel, so the migrate bundle stays small.
 *
 * 1. `CREATE SCHEMA customer_auth` (owned by the administrator).
 * 2. `@asafarim/app-auth`'s own migrations in it (`migrate()`, tracked in its `app_auth_migrations`,
 *    under the package's advisory lock), through a connection whose `search_path` is that schema:
 *    the package uses unqualified table names, so its tables land there and nowhere else.
 * 3. The runtime grants (`renderCustomerAuthGrantsScript`), after the tables exist.
 * 4. In `app-auth` mode only: copies every customer of `identity.users` that is not deleted into
 *    `customer_auth.app_auth_users` with the SAME id and address, so switching keeps the account,
 *    its orders, roles, consents and history; the person signs in with an e-mail code. A suspended
 *    customer is copied disabled. Idempotent (`ON CONFLICT DO NOTHING`): every deploy may run it.
 *
 * Nothing here logs an address.
 */
import { migrate } from "@asafarim/app-auth/migrations";
import { CUSTOMER_AUTH_SCHEMA, renderCustomerAuthGrantsScript } from "@igs/db/grants";
import pg from "pg";

export { CUSTOMER_AUTH_SCHEMA };

/** The connection settings `customerAuthPool` and `installCustomerAppAuth` share. */
export interface CustomerAuthConnection {
  readonly connectionString: string;
  /** `buildDbSsl(env).options`: the same TLS rule as every other connection (igs-pharma#77). */
  readonly ssl: pg.PoolConfig["ssl"];
  readonly max?: number;
}

/** A `pg` pool whose every connection works in `customer_auth` only (`search_path`). */
export function customerAuthPool({
  connectionString,
  ssl,
  max = 5,
}: CustomerAuthConnection): pg.Pool {
  const pool = new pg.Pool({
    connectionString,
    ssl,
    max,
    options: `-c search_path=${CUSTOMER_AUTH_SCHEMA}`,
  });
  // an idle client that loses its connection must not crash the process; the next query reconnects
  pool.on("error", () => undefined);
  return pool;
}

/**
 * The copy of step 4: customers that are not deleted, the address spelled as app-auth spells it
 * (NFC, lowercase; `identity.users.email` is citext, so it holds one row per spelling already).
 */
export const BACKFILL_CUSTOMERS_SQL = `
INSERT INTO ${CUSTOMER_AUTH_SCHEMA}.app_auth_users (id, email, created_at, disabled_at)
SELECT u.id,
       lower(normalize(u.email::text, NFC)),
       u.created_at,
       CASE WHEN u.status = 'active' THEN NULL ELSE now() END
FROM identity.users u
WHERE u.kind = 'customer' AND u.status <> 'deleted'
  AND length(u.email::text) BETWEEN 3 AND 254
ON CONFLICT DO NOTHING`;

export interface InstallResult {
  /** The package migrations applied by this run (empty when up to date). */
  readonly migrations: number[];
  /** Customers copied by this run (`null` outside `app-auth` mode: no copy is made). */
  readonly copied: number | null;
}

export async function installCustomerAppAuth(
  connection: CustomerAuthConnection & { readonly mode: "better-auth" | "app-auth" },
): Promise<InstallResult> {
  const admin = new pg.Client({
    connectionString: connection.connectionString,
    ssl: connection.ssl,
  });
  await admin.connect();
  try {
    await admin.query(`CREATE SCHEMA IF NOT EXISTS ${CUSTOMER_AUTH_SCHEMA}`);
  } finally {
    await admin.end();
  }
  const pool = customerAuthPool({ ...connection, max: 1 });
  try {
    const migrations = await migrate(pool);
    // one simple-protocol query: Postgres runs the whole script in one implicit transaction
    await pool.query(renderCustomerAuthGrantsScript());
    let copied: number | null = null;
    if (connection.mode === "app-auth") {
      copied = (await pool.query(BACKFILL_CUSTOMERS_SQL)).rowCount ?? 0;
    }
    return { migrations, copied };
  } finally {
    await pool.end();
  }
}
