import "server-only";

import { type AppAuth, type Logger, createAppAuth } from "@asafarim/app-auth/server";
import { FRESH_MFA_MS, STAFF_IDLE_MS, STAFF_SESSION_MAX_MS } from "@igs/module-identity";
import type pg from "pg";

/**
 * The back-office's staff sign-in with `@asafarim/app-auth` (`STAFF_AUTH_MODE=app-auth`, igs-pharma#254),
 * the package the storefront's customers already use, in its passkey-only mode. The level of today's
 * Better Auth set-up (36b, #90, #95, #100) is kept:
 *
 * - **passkeys only** (`signIn: "passkey"`), on the platform's own origin and RP ID (`AUTH_URL`), so the
 *   passkeys copied from Better Auth keep working. An e-mail code goes only to a staff account WITHOUT
 *   a passkey (new, or after an owner's "Reset sign-in") and opens a 15-minute enrolment session that
 *   can add one passkey and nothing else; the person then signs in with it;
 * - **invite-only**: no sign-up; accounts are made by the bootstrap CLI (and copied at migrate);
 * - **8 hours / 30 minutes** (#95); only interactive requests restart the idle clock (`touch`);
 * - **fresh = a passkey check in the last 10 minutes** (#100), also to add or remove a passkey; a
 *   staff member always keeps one passkey;
 * - **audited**: every passkey added or removed is reported to `onPasskeyEvent` and awaited (an added
 *   passkey whose audit fails is removed again; a removal is audited before it happens, #90 C5);
 * - the enrolment code mail goes through the outbox and the worker (`requestEnrolmentCode`, D-019).
 *
 * The user id is the `identity.users` id; roles, status and everything else stay in `identity`.
 * Cookies `__Host-igs-s.*` (host-only), English (the back-office's language).
 */

/** One enrolment code e-mail app-auth wants sent: always to an existing staff address. */
export interface StaffEnrolmentCodeMail {
  readonly to: string;
  readonly code: string;
}

/** Runs the `identity.mail.sign_in_code` command (`staff_enrol`). Resolves once the mail is QUEUED. */
export type RequestStaffEnrolmentCode = (mail: StaffEnrolmentCodeMail) => Promise<void>;

/** A passkey change app-auth made (or is about to make), for the audit trail. */
export interface StaffPasskeyEvent {
  readonly type: "mfa.enrolled" | "mfa.removed";
  readonly userId: string;
  readonly method: "passkey";
}

/** Audits a passkey change; throwing refuses it (an addition is undone, a removal does not happen). */
export type OnStaffPasskeyEvent = (event: StaffPasskeyEvent) => Promise<void>;

export interface StaffAppAuthDeps {
  /** A pool working in `staff_auth` (`staffAuthPool`): passkey-only mode needs a real pool. */
  readonly pool: pg.Pool;
  /** The platform origin (`AUTH_URL`): also the passkey origin; its host is the RP ID. */
  readonly origin: string;
  /** `STAFF_AUTH_SECRET`: at least 32 characters, never `AUTH_SECRET` or `CUSTOMER_AUTH_SECRET`. */
  readonly secret: string;
  readonly requestEnrolmentCode: RequestStaffEnrolmentCode;
  readonly onPasskeyEvent: OnStaffPasskeyEvent;
  readonly log?: Logger;
  /** Tests: run the deferred code e-mail where the test can wait for it. */
  readonly defer?: (work: Promise<void>) => void;
  /** Tests only. */
  readonly now?: () => number;
}

export function createStaffAppAuth(deps: StaffAppAuthDeps): AppAuth {
  return createAppAuth({
    origin: deps.origin.replace(/\/$/, ""),
    appName: "IGS-Pharma back-office",
    db: deps.pool,
    secret: deps.secret,
    signIn: "passkey",
    allowSignup: false,
    mailer: {
      // passkey-only, no sign-up: app-auth only ever sends the code that opens an enrolment session
      send: (message) => deps.requestEnrolmentCode({ to: message.to, code: message.code }),
    },
    onSecurityEvent: (event) =>
      deps.onPasskeyEvent({
        type: event.type === "passkey.added" ? "mfa.enrolled" : "mfa.removed",
        userId: event.userId,
        method: "passkey",
      }),
    // the edge (Caddy) sets X-Forwarded-For to ONE address on every IGS site (rate-limits.ts)
    trustProxy: true,
    defaultLocale: "en",
    cookiePrefix: "igs-s",
    // the same limits as Better Auth's staff sessions (#95, #100), in minutes
    session: {
      absoluteMinutes: STAFF_SESSION_MAX_MS / 60_000,
      idleMinutes: STAFF_IDLE_MS / 60_000,
      freshMinutes: FRESH_MFA_MS / 60_000,
    },
    ...(deps.log ? { log: deps.log } : {}),
    ...(deps.defer ? { defer: deps.defer } : {}),
    ...(deps.now ? { now: deps.now } : {}),
  });
}

/** How many passkeys each of these staff users has in `staff_auth` (the Staff page, the actor). */
export async function staffPasskeyCounts(
  pool: Pick<pg.Pool, "query">,
  userIds: readonly string[],
): Promise<ReadonlyMap<string, number>> {
  const counts = new Map<string, number>();
  if (userIds.length === 0) return counts;
  const { rows } = await pool.query<{ user_id: string; n: number }>(
    "SELECT user_id, count(*)::int AS n FROM app_auth_passkeys WHERE user_id = ANY($1::uuid[]) GROUP BY user_id",
    [userIds],
  );
  for (const row of rows) counts.set(row.user_id, row.n);
  return counts;
}
