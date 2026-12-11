import { newId } from "@igs/db/ids";
import { relations, sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  customType,
  index,
  integer,
  pgSchema,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Identity module tables (Better Auth core + twoFactor + passkey, REQ-SEC-01).
 * Owned by this module (D-001). Postgres schema `identity`; plural snake_case table names
 * per domain-model §1; UUIDv7 ids generated app-side (D-003); timestamptz everywhere.
 * RBAC (B-02, T-016): `roles`, `permissions`, `role_permissions` (seeded by migration from the
 * code catalogue) and `user_roles` (runtime assignments, scoped by `location_id`; NULL = all).
 *
 * Better Auth resolves tables by model name, so `usePlural: true` is set on the adapter and
 * the exported keys below are the plural model names (users, sessions, accounts, …).
 *
 * Generated from Better Auth 1.7.7 (`npx auth@1.7.7 generate`, then adapted). When upgrading
 * better-auth or its plugins, re-run the generator and diff against this file.
 *
 * Boundary (D-011): this module owns the identity tables AND the identity commands (role grants,
 * user status; `./commands.ts`), plus loading the RBAC catalogue (`./rbac.ts`). `@igs/auth`
 * imports it (adapter schema, actor resolution); it must NEVER import `@igs/auth`, which would
 * create a dependency cycle. It depends on `@igs/kernel` and the leaf `@igs/rbac` only.
 */
export const identity = pgSchema("identity");

/** Case-insensitive text; requires the `citext` extension (first migration). */
const citext = customType<{ data: string }>({
  dataType: () => "citext",
});

const id = () =>
  uuid("id")
    .primaryKey()
    .$defaultFn(() => newId());

const createdAt = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull();

/** Allowed values of the profile columns (text + CHECK, not pg enums: cheaper to evolve). */
export const USER_LOCALES = ["nl", "fr", "de", "en"] as const;
export const USER_KINDS = ["customer", "staff"] as const;
/** Role kinds: the user kinds plus `system` (roles held only by system actors, 36b). */
export const ROLE_KINDS = [...USER_KINDS, "system"] as const;
export const USER_STATUSES = ["active", "suspended", "deleted"] as const;
export const IDENTITY_ASSURANCE = ["none", "email", "itsme_high"] as const;

export type UserLocale = (typeof USER_LOCALES)[number];
export type UserKind = (typeof USER_KINDS)[number];
export type RoleKind = (typeof ROLE_KINDS)[number];
export type UserStatus = (typeof USER_STATUSES)[number];
export type IdentityAssurance = (typeof IDENTITY_ASSURANCE)[number];

const oneOf = (column: string, values: readonly string[]) =>
  sql.raw(`${column} IN (${values.map((v) => `'${v}'`).join(", ")})`);

export const users = identity.table(
  "users",
  {
    id: id(),
    name: text("name").notNull(),
    email: citext("email").notNull().unique(),
    emailVerified: boolean("email_verified").default(false).notNull(),
    image: text("image"),
    twoFactorEnabled: boolean("two_factor_enabled").default(false),
    // T-016: never client-settable (Better Auth additionalFields with input: false)
    locale: text("locale").$type<UserLocale>().default("nl").notNull(),
    kind: text("kind").$type<UserKind>().default("customer").notNull(),
    status: text("status").$type<UserStatus>().default("active").notNull(),
    identityAssurance: text("identity_assurance")
      .$type<IdentityAssurance>()
      .default("none")
      .notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  () => [
    check("users_locale_check", oneOf("locale", USER_LOCALES)),
    check("users_kind_check", oneOf("kind", USER_KINDS)),
    check("users_status_check", oneOf("status", USER_STATUSES)),
    check("users_identity_assurance_check", oneOf("identity_assurance", IDENTITY_ASSURANCE)),
  ],
);

export const sessions = identity.table(
  "sessions",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    /**
     * 36b: when this session proved a second factor (passkey with user verification, or a TOTP
     * code). NULL = not verified; the kernel rejects staff on such a session (`kernel.mfa_required`).
     * Written by the `@igs/auth` hooks only (Better Auth `additionalFields` with `input: false`), and
     * cleared on the user's other sessions when a factor is removed.
     */
    mfaVerifiedAt: timestamp("mfa_verified_at", { withTimezone: true }),
    /**
     * #100: when this session last passed a PASSKEY check (`/passkey/verify-authentication`), and
     * nothing else writes it. A TOTP code, a new passkey registration or a backup code mark the
     * session as verified (`mfa_verified_at`, the 2-step login gate) but never as freshly proven:
     * the 10-minute fresh check for sensitive changes, and for ADDING a factor, reads this column.
     */
    passkeyCheckedAt: timestamp("passkey_checked_at", { withTimezone: true }),
    /**
     * 36b: when this session was started by redeeming a bootstrap enrolment link. Only such a
     * session may enrol a staff user's FIRST factor; cleared once the session is MFA-verified.
     * Server-owned like `mfaVerifiedAt` (`input: false`).
     */
    enrolmentAt: timestamp("enrolment_at", { withTimezone: true }),
    /**
     * #95: the last interactive request this session made (NULL = none since sign-in, so the idle
     * clock starts at `created_at`). Background requests never write it. A staff session with no
     * activity for 30 minutes is refused; each session has its own clock.
     */
    lastActivityAt: timestamp("last_activity_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("sessions_user_id_idx").on(t.userId)],
);

export const accounts = identity.table(
  "accounts",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("accounts_user_id_idx").on(t.userId)],
);

export const verifications = identity.table(
  "verifications",
  {
    id: id(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verifications_identifier_idx").on(t.identifier)],
);

export const twoFactors = identity.table(
  "two_factors",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    secret: text("secret").notNull(),
    backupCodes: text("backup_codes").notNull(),
    verified: boolean("verified").default(true),
    failedVerificationCount: integer("failed_verification_count").default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
  },
  (t) => [
    index("two_factors_secret_idx").on(t.secret),
    index("two_factors_user_id_idx").on(t.userId),
  ],
);

export const passkeys = identity.table(
  "passkeys",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name"),
    publicKey: text("public_key").notNull(),
    credentialID: text("credential_id").notNull(),
    counter: integer("counter").notNull(),
    deviceType: text("device_type").notNull(),
    backedUp: boolean("backed_up").notNull(),
    transports: text("transports"),
    aaguid: text("aaguid"),
    createdAt: timestamp("created_at", { withTimezone: true }),
  },
  (t) => [
    index("passkeys_user_id_idx").on(t.userId),
    index("passkeys_credential_id_idx").on(t.credentialID),
  ],
);

// ── RBAC (T-016) ────────────────────────────────────────────────────────────────────────────────

/** Code-owned catalogue (`@igs/rbac`): rows are seeded by migration only (see the drift test). */
export const roles = identity.table(
  "roles",
  {
    key: text("key").primaryKey(),
    kind: text("kind").$type<RoleKind>().notNull(),
    description: text("description").notNull(),
  },
  () => [check("roles_kind_check", oneOf("kind", ROLE_KINDS))],
);

export const permissions = identity.table("permissions", {
  key: text("key").primaryKey(),
});

export const rolePermissions = identity.table(
  "role_permissions",
  {
    roleKey: text("role_key")
      .notNull()
      .references(() => roles.key, { onDelete: "cascade" }),
    permissionKey: text("permission_key")
      .notNull()
      .references(() => permissions.key, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.roleKey, t.permissionKey] })],
);

/**
 * Runtime role assignments. `location_id` NULL = every location (Phase 1 has one pharmacy); the
 * FK to `locations` is added fix-forward with B-06. Never cached across requests (T-016 Q2).
 */
export const userRoles = identity.table(
  "user_roles",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    roleKey: text("role_key")
      .notNull()
      .references(() => roles.key),
    locationId: uuid("location_id"),
    grantedBy: uuid("granted_by").references(() => users.id, { onDelete: "set null" }),
    grantedAt: timestamp("granted_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    unique("user_roles_user_role_location_unique")
      .on(t.userId, t.roleKey, t.locationId)
      .nullsNotDistinct(),
    index("user_roles_user_id_idx").on(t.userId),
  ],
);

export const usersRelations = relations(users, ({ many }) => ({
  sessions: many(sessions),
  accounts: many(accounts),
  twoFactors: many(twoFactors),
  passkeys: many(passkeys),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, { fields: [sessions.userId], references: [users.id] }),
}));

export const accountsRelations = relations(accounts, ({ one }) => ({
  user: one(users, { fields: [accounts.userId], references: [users.id] }),
}));

export const twoFactorsRelations = relations(twoFactors, ({ one }) => ({
  user: one(users, { fields: [twoFactors.userId], references: [users.id] }),
}));

export const passkeysRelations = relations(passkeys, ({ one }) => ({
  user: one(users, { fields: [passkeys.userId], references: [users.id] }),
}));

/**
 * Better Auth's database-backed rate limiter (igs-pharma#114): one row per limited key (route + IP),
 * shared by every app instance. Model name `rateLimits` (the adapter pluralises).
 */
export const rateLimits = identity.table("rate_limits", {
  id: id(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  /** Epoch milliseconds of the last counted request. */
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

/** Mail templates the identity flows ask for (igs-pharma#114). */
export const MAIL_TEMPLATES = [
  "verify_email",
  "reset_password",
  "account_exists",
  // early access (igs-pharma#199): to the requester, and the staff notice (sent to the configured
  // staff list, never to the requester; it names nobody)
  "early_access_received",
  "early_access_approved",
  "early_access_rejected",
  "early_access_revoked",
  "early_access_staff_notice",
  // igs-pharma#211: to an invited address that may have no account yet (`to_email`, `locale`)
  "early_access_invited",
  // customer sign-in with an e-mail code (CUSTOMER_AUTH_MODE=app-auth): to an address (`to_email`,
  // `locale`), with the code in `code`; the address may have no account yet (registration)
  "sign_in_code",
  "register_code",
  // staff without a passkey set one up with a code (STAFF_AUTH_MODE=app-auth, #254): to the staff address
  "staff_enrol_code",
  // field intake: staff invited this address to create a webshop account (`to_email`, `locale`)
  "customer_invited",
  // igs-pharma#279: staff sent a customer the webshop sign-in link again (Customers page)
  "customer_sign_in",
] as const;
export type MailTemplate = (typeof MAIL_TEMPLATES)[number];

/**
 * The link of one mail that waits for the worker (igs-pharma#114). The outbox event carries only this
 * row's id (`tokenRef`), never the link, so a verification or reset token appears in no event payload,
 * job or log. The mail worker (PR 2) reads the row, sends the mail and deletes it; rows past
 * `expires_at` are never sent. `url` is NULL for templates without a link (`account_exists`).
 *
 * A mail goes to a user (`user_id`: their address, name and language) or, for an early-access
 * invitation (igs-pharma#211), to an address that may have no account yet (`to_email` in `locale`).
 */
export const mailTokens = identity.table(
  "mail_tokens",
  {
    id: id(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    /** igs-pharma#211: the address of a mail to no user (an invitation); NULL when `user_id` is set. */
    toEmail: citext("to_email"),
    /** The language of a `to_email` mail (one of {@link USER_LOCALES}). */
    locale: text("locale"),
    template: text("template").$type<MailTemplate>().notNull(),
    url: text("url"),
    /**
     * The 6-digit code of a `sign_in_code` / `register_code` / `staff_enrol_code` mail, as secret as a link in `url`: never
     * in an event or a log, deleted with the row once sent, and the row expires with the code (10 min).
     * `@asafarim/app-auth` itself keeps only an HMAC of it.
     */
    code: text("code"),
    /**
     * The end date the mail states (igs-pharma#199: an early-access approval). NULL = none, or, for
     * `early_access_approved`, "until the shop opens".
     */
    validUntil: timestamp("valid_until", { withTimezone: true }),
    createdAt: createdAt(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    index("mail_tokens_user_id_idx").on(t.userId),
    index("mail_tokens_expires_at_idx").on(t.expiresAt),
    check("mail_tokens_template_check", oneOf("template", MAIL_TEMPLATES)),
    check(
      "mail_tokens_recipient_check",
      sql`(user_id IS NOT NULL AND to_email IS NULL AND locale IS NULL) OR (user_id IS NULL AND to_email IS NOT NULL AND locale IS NOT NULL)`,
    ),
    // NULL passes (a user's mail takes the user's language)
    check("mail_tokens_locale_check", oneOf("locale", USER_LOCALES)),
    // a code mail has its code and nothing else has one
    check(
      "mail_tokens_code_check",
      sql`(template IN ('sign_in_code', 'register_code', 'staff_enrol_code')) = (code IS NOT NULL) AND (code IS NULL OR code ~ '^[0-9]{6}$')`,
    ),
  ],
);

// ── Early access (igs-pharma#199) ───────────────────────────────────────────────────────────────

export const EARLY_ACCESS_STATUSES = ["pending", "approved", "rejected", "revoked"] as const;
export type EarlyAccessStatus = (typeof EARLY_ACCESS_STATUSES)[number];

/** The longest note or decision reason, in characters. */
export const EARLY_ACCESS_TEXT_MAX = 500;

/**
 * A person's request to see the gated storefront before launch, and the staff decision on it. The
 * GRANT is a row with status `approved` whose `expires_at` is in the future (or NULL: until launch);
 * it is read from here on every pass issue, never from anything the browser holds.
 *
 * One OPEN (`pending`) request per user (partial unique index): asking again updates its note. A
 * decided row stays as history; a new request after a rejection, revocation or expiry is a new row.
 * `invited_email` is for staff invitations (igs-pharma#211): an owner invites an address, the row is
 * `approved` with no `user_id` (an open INVITATION), and when a customer confirms that address the
 * row gets their `user_id` (redeemed). One open invitation per address (partial unique index on
 * `lower(invited_email)`): inviting again updates it. A row has a user, an invited address, or both.
 * Deleted with the user (erasure); decided rows are purged 12 months after they end, unredeemed
 * invitations 12 months after their window closed.
 */
export const earlyAccessRequests = identity.table(
  "early_access_requests",
  {
    id: id(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    invitedEmail: citext("invited_email"),
    status: text("status").$type<EarlyAccessStatus>().default("pending").notNull(),
    note: text("note"),
    requestedAt: timestamp("requested_at", { withTimezone: true }).defaultNow().notNull(),
    decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decisionReason: text("decision_reason"),
    /** Approved only: when the access ends; NULL = until the shop opens to everyone. */
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("early_access_requests_one_pending").on(t.userId).where(sql`status = 'pending'`),
    uniqueIndex("early_access_requests_one_invitation")
      .on(sql`lower(${t.invitedEmail})`)
      .where(sql`user_id IS NULL AND status IN ('pending', 'approved')`),
    index("early_access_requests_user_id_idx").on(t.userId),
    index("early_access_requests_status_idx").on(t.status, t.requestedAt),
    check("early_access_requests_status_check", oneOf("status", EARLY_ACCESS_STATUSES)),
    check(
      "early_access_requests_subject_check",
      sql`user_id IS NOT NULL OR invited_email IS NOT NULL`,
    ),
    check(
      "early_access_requests_note_length",
      sql.raw(`char_length(note) <= ${EARLY_ACCESS_TEXT_MAX}`),
    ),
    check(
      "early_access_requests_reason_length",
      sql.raw(`char_length(decision_reason) <= ${EARLY_ACCESS_TEXT_MAX}`),
    ),
    check("early_access_requests_decision_check", sql`(status = 'pending') = (decided_at IS NULL)`),
  ],
);

// ── Field intake (back-office) ──────────────────────────────────────────────────────────────────

/**
 * Where a field intake stands. `invited`: the mail went out and nobody has signed up with the address
 * yet (shown as expired after {@link FIELD_INTAKE_WINDOW_DAYS} days); `activated`: a customer confirmed
 * that address; `existing`: the address already had an account when staff entered it (no invitation
 * mail); `cancelled`: staff withdrew it.
 */
export const FIELD_INTAKE_STATUSES = ["invited", "activated", "existing", "cancelled"] as const;
export type FieldIntakeStatus = (typeof FIELD_INTAKE_STATUSES)[number];

/** The longest staff note on an intake, in characters. */
export const FIELD_INTAKE_NOTE_MAX = 200;

/** After this many days without a sign-up an invitation reads as expired (it can be sent again). */
export const FIELD_INTAKE_WINDOW_DAYS = 30;

/**
 * Field intake: a member of staff, at the counter or on the phone, invites someone to create their
 * webshop account. Nobody creates the account for them: the customer signs up with the address and
 * confirms it (a staff-made `users` row would collide with their own sign-up, `linkAppAuthCustomer`).
 *
 * Data minimisation: the address and the language only, plus an optional short staff note. The
 * address is kept only while the invitation is open: on activation the row points at the account
 * (`user_id`) and the address is cleared; on cancellation it is cleared. One open invitation per
 * address (partial unique index): entering it again renews it. Deleted with the account (erasure);
 * ended rows are purged 12 months after they end, unanswered ones 12 months after their window.
 */
export const fieldIntakes = identity.table(
  "field_intakes",
  {
    id: id(),
    email: citext("email"),
    locale: text("locale").$type<UserLocale>().notNull(),
    note: text("note"),
    /** The invitation also opened the shop before launch (an early-access invitation, 30 days). */
    earlyAccess: boolean("early_access").default(false).notNull(),
    status: text("status").$type<FieldIntakeStatus>().default("invited").notNull(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    invitedBy: uuid("invited_by").references(() => users.id, { onDelete: "set null" }),
    /** The last time the invitation was sent (entering the address again, or Send again). */
    invitedAt: timestamp("invited_at", { withTimezone: true }).notNull(),
    sendCount: integer("send_count").default(1).notNull(),
    /** When it was activated, found existing or cancelled; NULL while `invited`. */
    endedAt: timestamp("ended_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // on the citext column itself: case-insensitive, and usable by `email = …` lookups
    uniqueIndex("field_intakes_one_open")
      .on(t.email)
      .where(sql`status = 'invited'`),
    index("field_intakes_invited_at_idx").on(t.invitedAt),
    index("field_intakes_user_id_idx").on(t.userId),
    check("field_intakes_status_check", oneOf("status", FIELD_INTAKE_STATUSES)),
    check("field_intakes_locale_check", oneOf("locale", USER_LOCALES)),
    check("field_intakes_note_length", sql.raw(`char_length(note) <= ${FIELD_INTAKE_NOTE_MAX}`)),
    // an open invitation has its address and no account; an ended one has no address
    check(
      "field_intakes_open_check",
      sql`(status = 'invited') = (email IS NOT NULL) AND (status = 'invited') = (ended_at IS NULL)`,
    ),
    // an account for `activated` and `existing`; none while invited or once cancelled
    check(
      "field_intakes_user_check",
      sql`(status IN ('activated', 'existing')) = (user_id IS NOT NULL)`,
    ),
  ],
);
