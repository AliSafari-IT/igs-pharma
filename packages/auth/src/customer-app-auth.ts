import "server-only";

import { createHash } from "node:crypto";

import { type AppAuth, type Logger, createAppAuth } from "@asafarim/app-auth/server";

import type pg from "pg";

import { type CustomerAuthConnection, customerAuthPool } from "./customer-install";

/**
 * The storefront's customer sign-in with `@asafarim/app-auth` (`CUSTOMER_AUTH_MODE=app-auth`), the same
 * reusable package Knowledge (asafarim.dev) and Testora use: registration and sign-in with an e-mail
 * code, passkeys for the storefront's own host, sessions, rate limits and audit, all on the storefront
 * origin and in IGS's own database (schema `customer_auth`). No password is stored.
 *
 * IGS-specific choices:
 * - the code e-mail is NOT sent from the request: the mailer hands it to `requestSignInCode`, which
 *   the composition root runs as the `identity.mail.sign_in_code` command (outbox → worker, D-019),
 *   rendered with IGS's own templates;
 * - the user id is the `identity.users` id (`linkAppAuthCustomer`); roles, status and everything
 *   else stay in `identity`;
 * - cookies `__Host-igs-c.*` (host-only), a sign-in counts as fresh for 10 minutes (D-044, also the
 *   window to add or remove a passkey), Dutch by default.
 */

/** A sign-in counts as fresh this long (D-044), for app-auth's passkey changes and IGS's own checks. */
export const CUSTOMER_APP_AUTH_FRESH_MINUTES = 10;

/** One code e-mail app-auth wants sent. The address may have no account yet (`register`). */
export interface SignInCodeMail {
  readonly to: string;
  readonly code: string;
  readonly kind: "signin" | "register";
  readonly locale: "nl" | "fr" | "de" | "en";
}

/** Runs the `identity.mail.sign_in_code` command. Resolves once the mail is QUEUED (it counts as sent). */
export type RequestSignInCode = (mail: SignInCodeMail) => Promise<void>;

export interface CustomerAppAuthDeps {
  readonly connection: CustomerAuthConnection;
  /** The storefront origin (`STOREFRONT_URL`): also the passkey origin; its host is the RP ID. */
  readonly origin: string;
  /** `CUSTOMER_AUTH_SECRET`: at least 32 characters, never `AUTH_SECRET`. */
  readonly secret: string;
  readonly requestSignInCode: RequestSignInCode;
  readonly log?: Logger;
  /** Tests: run the deferred code e-mail where the test can wait for it. */
  readonly defer?: (work: Promise<void>) => void;
  /** Tests only. */
  readonly now?: () => number;
}

export function createCustomerAppAuth(deps: CustomerAppAuthDeps): AppAuth {
  return createAppAuth({
    origin: deps.origin.replace(/\/$/, ""),
    appName: "IGS-Pharma",
    db: customerAuthPool(deps.connection),
    secret: deps.secret,
    mailer: {
      send: (message) =>
        deps.requestSignInCode({
          to: message.to,
          code: message.code,
          kind: message.kind,
          locale: message.locale,
        }),
    },
    // the edge (Caddy) sets X-Forwarded-For to ONE address on every IGS site (rate-limits.ts)
    trustProxy: true,
    defaultLocale: "nl",
    cookiePrefix: "igs-c",
    session: { freshMinutes: CUSTOMER_APP_AUTH_FRESH_MINUTES },
    ...(deps.log ? { log: deps.log } : {}),
    ...(deps.defer ? { defer: deps.defer } : {}),
    ...(deps.now ? { now: deps.now } : {}),
  });
}

/** The value of cookie `name` in a `Cookie` header, or `undefined`. */
export function readCookie(header: string | null, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return undefined;
}

/**
 * app-auth's session row id for a session token (its SHA-256, as the package stores it): the
 * customer's `sessionId`, so the token itself never travels further than the cookie.
 */
export function appAuthSessionId(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * The newest sign-in each of these customers still has on record in `customer_auth` (igs-pharma#279,
 * the back-office Customers pages): app-auth keeps sessions until they are purged, so this is the
 * latest KNOWN sign-in, not a full history. Absent from the map: none on record.
 */
export async function customerLastSignIns(
  pool: Pick<pg.Pool, "query">,
  userIds: readonly string[],
): Promise<ReadonlyMap<string, Date>> {
  const last = new Map<string, Date>();
  if (userIds.length === 0) return last;
  const { rows } = await pool.query<{ user_id: string; at: Date }>(
    "SELECT user_id, max(authenticated_at) AS at FROM app_auth_sessions WHERE user_id = ANY($1::uuid[]) GROUP BY user_id",
    [userIds],
  );
  for (const row of rows) last.set(row.user_id, row.at);
  return last;
}
