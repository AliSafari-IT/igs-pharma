import "server-only";

import { passkey } from "@better-auth/passkey";
import { getEnv } from "@igs/config/env";
import type { Db } from "@igs/db";
import { getDb } from "@igs/db/client";
import { newId } from "@igs/db/ids";
import {
  type ResolvedActor,
  STAFF_SESSION_MAX_MS,
  type SessionEnd,
  customerLinkState,
  disableTotp,
  enforceSessionLimits,
  ensureRbacCatalogue,
  identitySchema,
  loadActor,
  sessionAllowed,
  sessionByToken,
  staffHoldsEmail,
  userKind,
} from "@igs/module-identity";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { twoFactor } from "better-auth/plugins";
import type pg from "pg";

import { createAdmin } from "@asafarim/app-auth/admin";
import type { AppAuth } from "@asafarim/app-auth/server";
import { buildDbSsl } from "@igs/config/db-ssl";
import {
  CUSTOMER_FRESH_MS,
  type CustomerAuth,
  type OnEmailVerified,
  type OnTermsAccepted,
  type RequestMail,
  createCustomerAuth,
} from "./customer";
import {
  type RequestSignInCode,
  appAuthSessionId,
  createCustomerAppAuth,
  customerLastSignIns,
  readCookie,
} from "./customer-app-auth";
import { customerAuthPool } from "./customer-install";
import {
  MFA_ERROR_CODES,
  type OnSecurityEvent,
  igsMfa,
  requireUserVerification,
} from "./mfa-plugin";
import { CLIENT_IP_FROM_EDGE, STAFF_RATE_LIMIT_RULES } from "./rate-limits";
import {
  type OnStaffPasskeyEvent,
  type RequestStaffEnrolmentCode,
  createStaffAppAuth,
  staffPasskeyCounts,
} from "./staff-app-auth";
import { staffAuthPool } from "./staff-install";

export interface AuthDeps {
  readonly db: Db;
  readonly secret: string;
  readonly baseURL: string;
  readonly onSecurityEvent: OnSecurityEvent;
  /**
   * Per-IP rate limiting ({@link STAFF_RATE_LIMIT_RULES}). On unless set to `false`, in every
   * environment (Better Auth's own default is production only): only tests that replay a flow many
   * times from one address turn it off.
   */
  readonly rateLimit?: boolean;
}

/**
 * The STAFF Better Auth instance (the platform). Exported for tests (real Postgres, injected deps);
 * apps use `getAuth()`. It refuses customer accounts: customers sign in on the storefront's own
 * instance (`createCustomerAuth`, D-044).
 */
export function createStaffAuth({
  db,
  secret,
  baseURL,
  onSecurityEvent,
  rateLimit = true,
}: AuthDeps) {
  return betterAuth({
    appName: "IGS-Pharma",
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: identitySchema,
      usePlural: true,
    }),
    secret,
    baseURL,
    advanced: {
      // UUIDv7 primary keys, generated app-side (D-003)
      database: { generateId: () => newId() },
      // 36b: Better Auth skips its Origin/CSRF checks when NODE_ENV=test; keep them on everywhere,
      // so tests exercise the same protection as production (e.g. login CSRF on /enrolment/redeem)
      disableOriginCheck: false,
      disableCSRFCheck: false,
      // the client's address for the per-IP limits below: one `X-Forwarded-For` value from the edge
      ipAddress: CLIENT_IP_FROM_EDGE,
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      // #91 (#64 E): nobody signs up. Staff are created by the bootstrap CLI or an owner; customer
      // accounts (Phase 1b) will open sign-up on purpose, with their own rules
      disableSignUp: true,
    },
    session: {
      // T-016 Q2: no roles/status in a signed cookie; every request re-reads the session row
      cookieCache: { enabled: false },
      // #95: a session ends 8 hours after sign-in and is never renewed (Better Auth's default is
      // 7 days, renewed on every visit). The 30-minute idle limit is the igs-mfa plugin's and
      // `resolveActor`'s: they read `identity.sessions.last_activity_at`.
      expiresIn: STAFF_SESSION_MAX_MS / 1000,
      disableSessionRefresh: true,
      // 36b: written by the igs-mfa plugin only, never from a request body
      additionalFields: {
        mfaVerifiedAt: { type: "date", input: false, required: false },
        // set by /enrolment/redeem only: the session may enrol a staff user's first factor
        enrolmentAt: { type: "date", input: false, required: false },
      },
    },
    user: {
      // T-016: profile columns are server-owned. `input: false` keeps them out of every client
      // body (a sign-up request cannot make itself `staff`); the DB defaults apply.
      additionalFields: {
        locale: { type: "string", input: false, required: false },
        kind: { type: "string", input: false, required: false },
        status: { type: "string", input: false, required: false },
        identityAssurance: { type: "string", input: false, required: false },
      },
    },
    rateLimit: {
      enabled: rateLimit,
      // in memory, per process: the platform runs as one container (see STAFF_RATE_LIMIT_RULES)
      storage: "memory",
      customRules: STAFF_RATE_LIMIT_RULES,
    },
    databaseHooks: {
      session: {
        create: {
          // T-016 Q6: suspended or deleted users get no new session
          // D-044: the staff instance signs in staff only
          before: async (session) =>
            (await userKind(db, session.userId)) === "staff" &&
            (await sessionAllowed(db, session.userId))
              ? undefined
              : false,
        },
      },
      user: {
        update: {
          // 36b: confirming a TOTP secret (the only user update /two-factor/verify-totp makes)
          after: async (user, ctx) => {
            if (ctx?.path !== "/two-factor/verify-totp" || user.twoFactorEnabled !== true) return;
            try {
              await onSecurityEvent({ type: "mfa.enrolled", userId: user.id, method: "totp" });
            } catch {
              // #90 C5: no audit entry, no authenticator app; the request fails
              await disableTotp(db, user.id);
              throw new APIError("INTERNAL_SERVER_ERROR", {
                code: MFA_ERROR_CODES.AUDIT_FAILED,
                message: MFA_ERROR_CODES.AUDIT_FAILED,
              });
            }
          },
        },
      },
    },
    plugins: [
      // staff have no password (bootstrap), so TOTP is set up on a signed-in session without one;
      // Better Auth still asks for the password when the user has one
      twoFactor({ allowPasswordless: true, issuer: "IGS-Pharma" }),
      passkey({
        rpName: "IGS-Pharma",
        origin: new URL(baseURL).origin,
        authenticatorSelection: { residentKey: "required", userVerification: "required" },
        // the library verifies with requireUserVerification: false; refuse without UV here
        registration: {
          afterVerification: ({ verification }) => requireUserVerification(verification),
        },
        authentication: {
          afterVerification: ({ verification }) => requireUserVerification(verification),
        },
      }),
      igsMfa({ db, onSecurityEvent }),
    ],
  });
}

/** The previous name of {@link createStaffAuth}, kept so existing callers and tests keep working. */
export const createAuth = createStaffAuth;

export type Auth = ReturnType<typeof createStaffAuth>;

let onSecurityEvent: OnSecurityEvent | undefined;
let requestStaffEnrolmentCode: RequestStaffEnrolmentCode | undefined;
let onStaffPasskeyEvent: OnStaffPasskeyEvent | undefined;

/**
 * Composition root hook (36b), the same pattern as `configureKernel`: each app calls it once, before
 * the first `getAuth()`, with a callback that audits the event (`recordSecurityEvent` from
 * `@igs/module-identity`, run as a `system_auth` actor). `getAuth()` refuses to start without it,
 * so a factor change can never go unaudited by omission. The platform also passes the two hooks of
 * `STAFF_AUTH_MODE=app-auth` (#254); `getStaffAppAuth()` refuses to start without them.
 */
export function configureAuth(options: {
  onSecurityEvent: OnSecurityEvent;
  /** `STAFF_AUTH_MODE=app-auth`: queues a staff enrolment code mail (`identity.mail.sign_in_code`). */
  requestStaffEnrolmentCode?: RequestStaffEnrolmentCode;
  /** `STAFF_AUTH_MODE=app-auth`: audits a passkey added or removed (`identity.security_event.record`). */
  onStaffPasskeyEvent?: OnStaffPasskeyEvent;
}): void {
  onSecurityEvent = options.onSecurityEvent;
  requestStaffEnrolmentCode = options.requestStaffEnrolmentCode;
  onStaffPasskeyEvent = options.onStaffPasskeyEvent;
}

let _auth: Auth | undefined;

/**
 * Lazy, memoised Better Auth instance. Never call at module top level:
 * it reads env and opens the DB pool on first use (not on import).
 */
export function getAuth(): Auth {
  if (!_auth) {
    const env = getEnv();
    if (!onSecurityEvent) {
      throw new Error("auth.not_configured: call configureAuth({ onSecurityEvent }) first");
    }
    _auth = createStaffAuth({
      db: getDb(),
      secret: env.AUTH_SECRET,
      baseURL: env.AUTH_URL,
      onSecurityEvent,
    });
  }
  return _auth;
}

// --- staff with @asafarim/app-auth (STAFF_AUTH_MODE=app-auth, igs-pharma#254) ------------------------------------

/** Which sign-in the back-office's staff use (`STAFF_AUTH_MODE`); customers are never affected. */
export type StaffAuthMode = "better-auth" | "app-auth";

export function staffAuthMode(): StaffAuthMode {
  return getEnv().STAFF_AUTH_MODE;
}

let _staffAppAuth: { auth: AppAuth; pool: ReturnType<typeof staffAuthPool> } | undefined;

function staffAppAuthInstance() {
  if (!_staffAppAuth) {
    const env = getEnv();
    if (env.STAFF_AUTH_MODE !== "app-auth") {
      throw new Error("auth.not_configured: STAFF_AUTH_MODE is not app-auth");
    }
    if (!requestStaffEnrolmentCode || !onStaffPasskeyEvent) {
      throw new Error(
        "auth.not_configured: call configureAuth({ requestStaffEnrolmentCode, onStaffPasskeyEvent }) first",
      );
    }
    if (!env.STAFF_AUTH_SECRET) {
      throw new Error("auth.not_configured: STAFF_AUTH_SECRET is not set");
    }
    if (
      env.STAFF_AUTH_SECRET === env.AUTH_SECRET ||
      env.STAFF_AUTH_SECRET === env.CUSTOMER_AUTH_SECRET
    ) {
      throw new Error(
        "auth.not_configured: STAFF_AUTH_SECRET must differ from AUTH_SECRET and CUSTOMER_AUTH_SECRET",
      );
    }
    const pool = staffAuthPool({
      connectionString: env.DATABASE_URL,
      ssl: buildDbSsl(env).options,
      max: Math.max(2, Math.floor(env.DATABASE_MAX_CONNECTIONS / 2)),
    });
    const auth = createStaffAppAuth({
      pool,
      origin: new URL(env.AUTH_URL).origin,
      secret: env.STAFF_AUTH_SECRET,
      requestEnrolmentCode: requestStaffEnrolmentCode,
      onPasskeyEvent: onStaffPasskeyEvent,
    });
    _staffAppAuth = { auth, pool };
  }
  return _staffAppAuth;
}

/**
 * Lazy, memoised app-auth installation on the PLATFORM origin (`STAFF_AUTH_MODE=app-auth`). Never call at
 * module top level: it reads env and opens its pool on first use. Refuses to start without
 * `STAFF_AUTH_SECRET` (different from the other two secrets) or the composition root's hooks: a
 * half-configured sign-in never answers.
 */
export function getStaffAppAuth(): AppAuth {
  return staffAppAuthInstance().auth;
}

/** Passkeys per staff user in `staff_auth` (the Staff page in `app-auth` mode). */
export function staffAppAuthPasskeyCounts(
  userIds: readonly string[],
): Promise<ReadonlyMap<string, number>> {
  return staffPasskeyCounts(staffAppAuthInstance().pool, userIds);
}

/**
 * After an owner's "Reset sign-in" (`identity.factors.reset`, already authorised and audited) in
 * `app-auth` mode: the person's app-auth passkeys, sessions and codes go too, so they can only set up
 * a new passkey with an e-mail code. Idempotent: a failed call can be repeated.
 */
export async function resetStaffAppAuthSignIn(userId: string): Promise<void> {
  await createAdmin(staffAppAuthInstance().pool).resetUser(userId);
}

/**
 * Creates the app-auth account of a staff member just added on the Staff page (`app-auth` mode,
 * igs-pharma#256), with the identity id. Safe to repeat; a deploy's migrate run also copies any staff
 * member still missing.
 */
export async function createStaffAppAuthAccount(userId: string, email: string): Promise<void> {
  await createAdmin(staffAppAuthInstance().pool).createUser({ email, id: userId });
}

/**
 * Keeps the app-auth account in step with the identity status (`app-auth` mode): a suspended or deleted
 * staff member is disabled there (their sessions end, no enrolment code is sent), a reactivated one is
 * enabled again. `identity` stays the authority: the actor is refused for any status but `active` anyway.
 */
export async function syncStaffAppAuthStatus(userId: string, active: boolean): Promise<void> {
  await createAdmin(staffAppAuthInstance().pool).setDisabled(userId, !active);
}

/** The app-auth staff session cookie's name (`__Host-igs-s.sid` over HTTPS). */
const staffAppAuthCookie = () => getStaffAppAuth().cookieNames.session;

/**
 * Whether the request carries a staff session cookie of the CURRENT mode (no database work): pages use
 * it to skip all auth set-up for signed-out visitors.
 */
export function hasStaffSessionCookie(cookie: string | null): boolean {
  if (staffAuthMode() === "app-auth") {
    return /(?:^|;\s*)(?:__Host-)?igs-s\.sid=/.test(cookie ?? "");
  }
  return sessionTokenFromCookies(cookie) !== null;
}

/** A staff member who may add their first passkey and nothing else (an app-auth enrolment session). */
export interface StaffEnrolment {
  readonly userId: string;
  readonly email: string;
  readonly expiresAt: Date;
}

/** The enrolment session of this request (`STAFF_AUTH_MODE=app-auth`), or `null`. Never restarts a clock. */
export async function resolveStaffEnrolment(headers: Headers): Promise<StaffEnrolment | null> {
  if (staffAuthMode() !== "app-auth") return null;
  const auth = getStaffAppAuth();
  const token = readCookie(headers.get("cookie"), staffAppAuthCookie());
  if (!token) return null;
  const enrolment = await auth.enrolmentFromToken(token, { touch: false });
  if (!enrolment) return null;
  // staff only: the copy and the bootstrap CLI only ever put staff in staff_auth, but check anyway
  if ((await userKind(getDb(), enrolment.id)) !== "staff") return null;
  return { userId: enrolment.id, email: enrolment.email, expiresAt: new Date(enrolment.expiresAt) };
}

/**
 * The app-auth half of {@link resolveSession}: app-auth checks the session (8 h / 30 min, revocation, a
 * disabled account) and touches its idle clock only for an interactive request; IGS then loads the
 * actor from `identity` for the SAME id, on every request, and only a `staff` user is one. The
 * session's proof is app-auth's: in passkey-only mode every session signed in with a passkey, so it is
 * verified, and its last passkey check is the fresh proof (#100).
 */
async function resolveAppAuthStaff(
  headers: Headers,
  options: { locationId?: string | null; interactive: boolean },
): Promise<SessionResolution | null> {
  const auth = getStaffAppAuth();
  const token = readCookie(headers.get("cookie"), staffAppAuthCookie());
  if (!token) return null; // no session cookie → no database work at all
  const user = await auth.userFromToken(token, { touch: options.interactive });
  if (!user || user.method !== "passkey") return null;
  const db = getDb();
  if ((await userKind(db, user.id)) !== "staff") return null;
  await ensureRbacCatalogue(db);
  const passkeys = (await staffAppAuthPasskeyCounts([user.id])).get(user.id) ?? 0;
  const actor = await loadActor(db, user.id, {
    ...(options.locationId === undefined ? {} : { locationId: options.locationId }),
    appAuth: {
      passkeyCheckedAt: user.passkeyCheckedAt === null ? null : new Date(user.passkeyCheckedAt),
      passkeys,
    },
  });
  return actor?.kind === "staff" ? { actor } : null;
}

export type Session = Auth["$Infer"]["Session"];
export type User = Session["user"];

export type { ResolvedActor, RoleGrant } from "@igs/module-identity";
export { MFA_ERROR_CODES, type OnSecurityEvent, type SecurityEvent } from "./mfa-plugin";
export { STAFF_RATE_LIMIT_RULES } from "./rate-limits";
export {
  type OnStaffPasskeyEvent,
  type RequestStaffEnrolmentCode,
  type StaffAppAuthDeps,
  type StaffEnrolmentCodeMail,
  type StaffPasskeyEvent,
  createStaffAppAuth,
} from "./staff-app-auth";

/** What the edge learns about a request's session: the actor, or why a staff session just ended. */
export type SessionResolution =
  | { readonly actor: ResolvedActor; readonly ended?: undefined }
  | { readonly actor?: undefined; readonly ended: SessionEnd };

/** The Better Auth session token in a `Cookie` header (`__Secure-` prefixed over HTTPS), or `null`. */
export function sessionTokenFromCookies(cookie: string | null): string | null {
  const match = /(?:^|;\s*)(?:__Secure-)?better-auth\.session_token=([^;]+)/.exec(cookie ?? "");
  if (!match?.[1]) return null;
  try {
    return decodeURIComponent(match[1]).split(".")[0] || null;
  } catch {
    return null;
  }
}

/**
 * The edge adapter's actor for this request (T-016 Q2): validates the Better Auth session, applies
 * the staff session limits (#95: 8 hours after sign-in, 30 minutes without activity), then loads
 * the user's status, kind and role grants from the database. `null` when there is no valid session
 * or the user is not `active`; `{ ended }` when a staff session has just run out (it is deleted
 * here, so nothing can revive it) so the sign-in page can say why. Only a `staff` user is an actor
 * here: any other kind (a customer's session presented to the platform) is `null`.
 *
 * `interactive` says whether the request is something the person did (a navigation, a form or
 * Server Action): only then does it restart the idle clock. Background requests (the browser's own
 * session check, prefetches, polling) pass `false` and never keep a session alive. `mfaVerified` is
 * for THIS session (36b). Loads the RBAC catalogue on first use. Memoise per request in the app
 * (React `cache()`), never across requests.
 */
export async function resolveSession(
  headers: Headers,
  options: { locationId?: string | null; interactive: boolean; now?: Date },
): Promise<SessionResolution | null> {
  if (staffAuthMode() === "app-auth") return resolveAppAuthStaff(headers, options);
  const token = sessionTokenFromCookies(headers.get("cookie"));
  if (token) {
    const db = getDb();
    const named = await sessionByToken(db, token);
    if (named) {
      const ended = await enforceSessionLimits(db, {
        userId: named.userId,
        sessionId: named.id,
        now: options.now ?? new Date(),
        touch: options.interactive,
      });
      if (ended) return { ended };
    }
  }
  // no session cookie → no database work at all (public pages stay cheap)
  const session = await getAuth().api.getSession({ headers });
  if (!session) return null;
  const db = getDb();
  await ensureRbacCatalogue(db);
  const actor = await loadActor(db, session.user.id, {
    ...(options.locationId === undefined ? {} : { locationId: options.locationId }),
    sessionId: session.session.id,
  });
  // D-044: the back-office serves staff only. A customer's session row is valid for this instance
  // too (same table, same AUTH_SECRET: a renamed storefront cookie verifies), so the kind decides
  return actor?.kind === "staff" ? { actor } : null;
}

/** `resolveSession` for callers that only need the actor (an ended session is "no actor"). */
export async function resolveActor(
  headers: Headers,
  options: { locationId?: string | null; interactive?: boolean; now?: Date } = {},
): Promise<ResolvedActor | null> {
  const resolved = await resolveSession(headers, { interactive: false, ...options });
  return resolved?.actor ?? null;
}

// --- customers (igs-pharma#114, D-044) -------------------------------------------------------------------------

export {
  CUSTOMER_COOKIE_PREFIX,
  CUSTOMER_FRESH_MS,
  CUSTOMER_PASSWORD_MIN,
  CUSTOMER_SESSION_MAX_S,
  CUSTOMER_SESSION_REFRESH_S,
  type CustomerAuth,
  type CustomerAuthDeps,
  type OnEmailVerified,
  type OnTermsAccepted,
  type RequestMail,
  TERMS_NOT_ACCEPTED,
  createCustomerAuth,
} from "./customer";

export {
  CUSTOMER_APP_AUTH_FRESH_MINUTES,
  type CustomerAppAuthDeps,
  type RequestSignInCode,
  type SignInCodeMail,
  createCustomerAppAuth,
} from "./customer-app-auth";

/** Which sign-in the storefront's customers use (`CUSTOMER_AUTH_MODE`); staff are never affected. */
export type CustomerAuthMode = "better-auth" | "app-auth";

export function customerAuthMode(): CustomerAuthMode {
  return getEnv().CUSTOMER_AUTH_MODE;
}

/**
 * Links a customer who signed in with app-auth to their `identity.users` row (the same id): the
 * `identity.customer.link` command, run by the composition root. `refused` when the row may not be
 * linked (the address belongs to another account): no session, nothing created.
 */
export type LinkCustomer = (input: {
  readonly userId: string;
  readonly email: string;
}) => Promise<"created" | "confirmed" | "existing" | "not_customer" | "refused">;

let requestMail: RequestMail | undefined;
let onTermsAccepted: OnTermsAccepted | undefined;
let onEmailVerified: OnEmailVerified | undefined;
let requestSignInCode: RequestSignInCode | undefined;
let linkCustomer: LinkCustomer | undefined;

/**
 * Composition root hook for the storefront (like `configureAuth`): the callback that turns a mail
 * request into the `identity.mail.request` command. `getCustomerAuth()` refuses to start without it,
 * so a verification or reset mail can never be silently dropped, nor without `onTermsAccepted`, which
 * saves the proof that a new customer accepted the terms (igs-pharma#305). `onEmailVerified` answers a
 * field-intake invitation to the confirmed address.
 */
export function configureCustomerAuth(options: {
  requestMail: RequestMail;
  onTermsAccepted?: OnTermsAccepted;
  onEmailVerified?: OnEmailVerified;
  /** `CUSTOMER_AUTH_MODE=app-auth`: queues a sign-in code mail (`identity.mail.sign_in_code`). */
  requestSignInCode?: RequestSignInCode;
  /** `CUSTOMER_AUTH_MODE=app-auth`: links an app-auth account to its identity row. */
  linkCustomer?: LinkCustomer;
}): void {
  requestMail = options.requestMail;
  onTermsAccepted = options.onTermsAccepted;
  onEmailVerified = options.onEmailVerified;
  requestSignInCode = options.requestSignInCode;
  linkCustomer = options.linkCustomer;
}

let _customerAuth: CustomerAuth | undefined;

/**
 * Lazy, memoised customer instance on the STOREFRONT origin (`STOREFRONT_URL`). Never call at module
 * top level: it reads env and opens the DB pool on first use.
 */
export function getCustomerAuth(): CustomerAuth {
  if (!_customerAuth) {
    const env = getEnv();
    if (!requestMail) {
      throw new Error("auth.not_configured: call configureCustomerAuth({ requestMail }) first");
    }
    if (!onTermsAccepted) {
      throw new Error("auth.not_configured: call configureCustomerAuth({ onTermsAccepted }) first");
    }
    if (!env.STOREFRONT_URL) {
      throw new Error("auth.not_configured: STOREFRONT_URL is not set");
    }
    _customerAuth = createCustomerAuth({
      db: getDb(),
      secret: env.AUTH_SECRET,
      baseURL: env.STOREFRONT_URL,
      requestMail,
      onTermsAccepted,
      ...(onEmailVerified ? { onEmailVerified } : {}),
    });
  }
  return _customerAuth;
}

let _customerAppAuth: AppAuth | undefined;

/**
 * Lazy, memoised app-auth installation on the STOREFRONT origin (`CUSTOMER_AUTH_MODE=app-auth`). Never
 * call at module top level: it reads env and opens its pool on first use. Refuses to start without
 * `STOREFRONT_URL`, `CUSTOMER_AUTH_SECRET` or the composition root's `requestSignInCode` and
 * `linkCustomer`: a half-configured sign-in never answers.
 */
export function getCustomerAppAuth(): AppAuth {
  if (!_customerAppAuth) {
    const env = getEnv();
    if (env.CUSTOMER_AUTH_MODE !== "app-auth") {
      throw new Error("auth.not_configured: CUSTOMER_AUTH_MODE is not app-auth");
    }
    if (!requestSignInCode || !linkCustomer) {
      throw new Error(
        "auth.not_configured: call configureCustomerAuth({ requestSignInCode, linkCustomer }) first",
      );
    }
    if (!env.STOREFRONT_URL) {
      throw new Error("auth.not_configured: STOREFRONT_URL is not set");
    }
    if (!env.CUSTOMER_AUTH_SECRET) {
      throw new Error("auth.not_configured: CUSTOMER_AUTH_SECRET is not set");
    }
    if (env.CUSTOMER_AUTH_SECRET === env.AUTH_SECRET) {
      throw new Error("auth.not_configured: CUSTOMER_AUTH_SECRET must differ from AUTH_SECRET");
    }
    _customerAppAuth = createCustomerAppAuth({
      connection: {
        connectionString: env.DATABASE_URL,
        ssl: buildDbSsl(env).options,
        max: Math.max(2, Math.floor(env.DATABASE_MAX_CONNECTIONS / 2)),
      },
      origin: new URL(env.STOREFRONT_URL).origin,
      secret: env.CUSTOMER_AUTH_SECRET,
      requestSignInCode,
    });
  }
  return _customerAppAuth;
}

let _customerAdminPool: pg.Pool | undefined;

/**
 * A small pool on `customer_auth` for the back-office (igs-pharma#279), which never answers customer
 * sign-ins itself: it only reads when customers last signed in and disables or re-enables an account.
 * Needs no `CUSTOMER_AUTH_SECRET`. Lazy; never at module top level.
 */
function customerAdminPool(): pg.Pool {
  if (!_customerAdminPool) {
    const env = getEnv();
    _customerAdminPool = customerAuthPool({
      connectionString: env.DATABASE_URL,
      ssl: buildDbSsl(env).options,
      max: 2,
    });
  }
  return _customerAdminPool;
}

/**
 * When these customers last signed in with app-auth (`CUSTOMER_AUTH_MODE=app-auth`), for the
 * Customers pages; an empty map in `better-auth` mode (their sessions are in `identity.sessions`).
 */
export async function customerAppAuthLastSignIns(
  userIds: readonly string[],
): Promise<ReadonlyMap<string, Date>> {
  if (customerAuthMode() !== "app-auth") return new Map();
  return customerLastSignIns(customerAdminPool(), userIds);
}

/**
 * Keeps a customer's app-auth account in step with the identity status after the Customers page
 * suspended or reactivated them (`app-auth` mode; nothing to do otherwise): a suspended one is disabled
 * there (their sessions end, no sign-in code is sent), a reactivated one enabled again. `identity`
 * stays the authority: `loadActor` refuses any status but `active` anyway. Safe to repeat.
 */
export async function syncCustomerAppAuthStatus(userId: string, active: boolean): Promise<void> {
  if (customerAuthMode() !== "app-auth") return;
  await createAdmin(customerAdminPool()).setDisabled(userId, !active);
}

/** A signed-in customer, as the storefront's Server Actions need them. */
export interface CustomerSession {
  readonly actor: ResolvedActor;
  readonly sessionId: string;
  /**
   * When the person signed in (a refresh does not move it): the base of {@link requireFreshSession}.
   * `null` with app-auth, which says whether the sign-in is fresh instead (`fresh`).
   */
  readonly signedInAt: Date | null;
  /** Signed in within {@link CUSTOMER_FRESH_MS} when the session was resolved. */
  readonly fresh: boolean;
}

/**
 * The customer for this request, or `null`: no session, a suspended account, or an account that is
 * not a customer (a staff session cookie never works here; kind is checked again on every request,
 * not only at sign-in). Memoise per request in the app, never across requests.
 */
export async function resolveCustomerSession(headers: Headers): Promise<CustomerSession | null> {
  if (customerAuthMode() === "app-auth") return resolveAppAuthCustomer(headers);
  const session = await getCustomerAuth().api.getSession({ headers });
  if (!session) return null;
  const db = getDb();
  if ((await userKind(db, session.user.id)) !== "customer") return null;
  await ensureRbacCatalogue(db);
  const actor = await loadActor(db, session.user.id, { sessionId: session.session.id });
  if (!actor || actor.kind !== "customer") return null;
  const signedInAt = new Date(session.session.createdAt);
  return {
    actor,
    sessionId: session.session.id,
    signedInAt,
    fresh: isFreshSession({ signedInAt }),
  };
}

/**
 * The app-auth half of {@link resolveCustomerSession}: app-auth checks the session (its own bounds,
 * revocation, a disabled account); IGS then checks, on every request, that the SAME id is an active
 * `customer` in `identity` and loads the actor from there. A new account (registered with a code) or
 * one whose address was never confirmed is linked first; a staff row, or an address held by another
 * account, gets no session.
 */
async function resolveAppAuthCustomer(headers: Headers): Promise<CustomerSession | null> {
  const auth = getCustomerAppAuth();
  const token = readCookie(headers.get("cookie"), auth.cookieNames.session);
  if (!token) return null; // no session cookie → no database work at all
  const user = await auth.userFromToken(token);
  if (!user) return null;
  const db = getDb();
  const state = await customerLinkState(db, user.id);
  if (state && state.kind !== "customer") return null;
  if (!state || !state.emailVerified) {
    const outcome = await linkCustomer?.({ userId: user.id, email: user.email });
    if (outcome !== "created" && outcome !== "confirmed" && outcome !== "existing") return null;
    if (outcome !== "existing" && onEmailVerified) await onEmailVerified({ userId: user.id });
  }
  await ensureRbacCatalogue(db);
  // no `sessionId` for loadActor: identity.sessions holds Better Auth sessions only, and the
  // second-factor state it reads there is staff-only
  const actor = await loadActor(db, user.id);
  if (!actor || actor.kind !== "customer") return null;
  return { actor, sessionId: appAuthSessionId(token), signedInAt: null, fresh: user.fresh };
}

/**
 * Whether this request's STOREFRONT session belongs to a staff account. A staff session never works
 * on the storefront ({@link resolveCustomerSession} gives `null`); this lets the storefront say so
 * instead of sending the person back to the sign-in page without a word. With app-auth, a staff
 * member who signs in with their staff address gets an app-auth account of its own in the
 * storefront's store (`customer_auth`, never the back-office's): its id has no identity row, and its
 * address is held by the staff row. Never a lookup that keeps the session alive.
 */
export async function customerSessionIsStaff(headers: Headers): Promise<boolean> {
  const db = getDb();
  if (customerAuthMode() === "app-auth") {
    const user = await storefrontAppAuthUser(headers);
    if (!user) return false;
    const state = await customerLinkState(db, user.id);
    return state ? state.kind === "staff" : staffHoldsEmail(db, user.email);
  }
  const session = await getCustomerAuth().api.getSession({ headers });
  if (!session) return false;
  return (await userKind(db, session.user.id)) === "staff";
}

/**
 * Ends a staff account's storefront session (after {@link customerSessionIsStaff}): with app-auth,
 * every session of that account in the storefront's own app-auth, which holds nothing else of
 * theirs (the back-office sign-in is another store and stays signed in). The caller also clears the
 * cookie. Does nothing for a customer: only a staff session is ever ended here.
 */
export async function endStaffCustomerSession(headers: Headers): Promise<void> {
  if (customerAuthMode() !== "app-auth") return;
  if (!(await customerSessionIsStaff(headers))) return;
  const user = await storefrontAppAuthUser(headers);
  if (user) await getCustomerAppAuth().revokeUser(user.id);
}

async function storefrontAppAuthUser(headers: Headers) {
  const auth = getCustomerAppAuth();
  const token = readCookie(headers.get("cookie"), auth.cookieNames.session);
  if (!token) return null;
  return auth.userFromToken(token, { touch: false });
}

/**
 * Whether the customer signed in at most `maxAgeMs` before `now`. A session without a sign-in time
 * (app-auth) answers with the `fresh` it was resolved with (app-auth's window is the same 10 minutes).
 */
export function isFreshSession(
  session: { readonly signedInAt: Date | null; readonly fresh?: boolean },
  maxAgeMs: number = CUSTOMER_FRESH_MS,
  now: Date = new Date(),
): boolean {
  if (session.signedInAt === null) return session.fresh === true;
  return now.getTime() - session.signedInAt.getTime() <= maxAgeMs;
}

/** Thrown by {@link requireFreshSession}: the person must sign in again before this action. */
export class FreshSessionRequiredError extends Error {
  readonly code = "auth.fresh_session_required";
  constructor() {
    super("auth.fresh_session_required");
  }
}

/**
 * Guard for sensitive customer commands (change e-mail or password, data export or erasure): passes
 * for a sign-in at most `maxAgeMs` old (default 10 minutes), otherwise throws
 * {@link FreshSessionRequiredError}, which the caller maps to "please sign in again".
 */
export function requireFreshSession(
  session: { readonly signedInAt: Date | null; readonly fresh?: boolean },
  maxAgeMs: number = CUSTOMER_FRESH_MS,
  now: Date = new Date(),
): void {
  if (!isFreshSession(session, maxAgeMs, now)) throw new FreshSessionRequiredError();
}
