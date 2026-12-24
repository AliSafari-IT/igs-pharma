import { z } from "zod";

/**
 * TLS to PostgreSQL (igs-pharma#77), read by every database connection through `buildDbSsl()`
 * (`@igs/config/db-ssl`): `verify` checks the server certificate chain and host name (the default
 * in production); `insecure-dev` encrypts but does not verify (explicit opt-in); `off` is plain
 * TCP (the default outside production, refused in production). `DATABASE_SSL_CA` adds a private CA:
 * PEM text (escaped `\n` allowed) or the path of a PEM file; it is never logged.
 */
export const dbSslEnv = z.object({
  DATABASE_SSL: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.enum(["verify", "insecure-dev", "off"]).optional(),
  ),
  DATABASE_SSL_CA: z.preprocess((v) => (v === "" ? undefined : v), z.string().optional()),
});

/** Composable per-concern schemas: each process parses only what it uses (T-005b). */
export const dbEnv = z.object({
  DATABASE_URL: z.string().url().describe("PostgreSQL connection string"),
  DATABASE_MAX_CONNECTIONS: z.coerce.number().int().min(1).max(100).default(10),
  ...dbSslEnv.shape,
});

/**
 * The DSN of the one-shot operator entries (igs-pharma#66): the migrate entry and the
 * `bootstrap-owner` / `seed-catalog` CLIs. It connects as the administrative role that owns the
 * schemas, whereas `DATABASE_URL` is the runtime role (`igs_app` / `igs_worker`), which can never
 * run DDL. Read it with `migrateDsn()`, never from `process.env` directly.
 */
export const migrateEnv = z.object({
  DATABASE_MIGRATE_URL: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z
      .string()
      .url()
      .optional()
      .describe("PostgreSQL DSN of the administrative (schema-owning) role"),
  ),
});

export const authEnv = z.object({
  AUTH_SECRET: z.string().min(32).describe("Better Auth HMAC secret (≥32 chars)"),
  AUTH_URL: z.string().url().describe("Canonical app URL for Better Auth callbacks"),
  /**
   * The storefront's public origin (igs-pharma#114): the customer auth instance lives there, with its
   * own cookies. Optional while customer accounts are off; required when they are switched on.
   */
  STOREFRONT_URL: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.string().url().optional().describe("Public origin of the storefront (customer accounts)"),
  ),
  /**
   * The back-office's public origin: the storefront's sign-in page links staff to its sign-in. Optional:
   * unset (or not an http/https URL) shows no link.
   */
  BACK_OFFICE_URL: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.string().url().optional().describe("Public origin of the back-office (staff sign-in link)"),
  ),
});

/**
 * Which sign-in the storefront's customers use (igs-pharma, customer app-auth): `better-auth` (the
 * default: e-mail + password, D-044) or `app-auth` (`@asafarim/app-auth`: e-mail codes and passkeys,
 * accounts in the `customer_auth` schema keyed by the same user ids as `identity.users`). Staff are
 * not affected. The worker's migrate entry reads it too: in `app-auth` mode it copies the customers
 * into `customer_auth` (same id, same address), so switching keeps every account, order and role.
 */
export const customerAuthModeEnv = z.object({
  CUSTOMER_AUTH_MODE: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.enum(["better-auth", "app-auth"]).default("better-auth"),
  ),
});

/**
 * The customer app-auth installation's own secret (code and rate-limit hashes): at least 32
 * characters, never `AUTH_SECRET` (one key per system). Required when `CUSTOMER_AUTH_MODE=app-auth`;
 * the storefront refuses to start customer sign-in without it.
 */
export const customerAppAuthEnv = z.object({
  ...customerAuthModeEnv.shape,
  CUSTOMER_AUTH_SECRET: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.string().min(32).optional().describe("@asafarim/app-auth secret for customers (≥32 chars)"),
  ),
});

/**
 * Which sign-in the back-office's STAFF use (igs-pharma#254): `better-auth` (the default: passkey-first
 * with the igs-mfa plugin, 36b) or `app-auth` (`@asafarim/app-auth` with `signIn: "passkey"`: passkeys
 * only, accounts in the `staff_auth` schema keyed by the same user ids as `identity.users`). Customers
 * are not affected. The worker reads it too: in `app-auth` mode the migrate entry copies the staff and
 * their passkeys into `staff_auth`, and the bootstrap CLI creates and resets accounts there.
 */
export const staffAuthModeEnv = z.object({
  STAFF_AUTH_MODE: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.enum(["better-auth", "app-auth"]).default("better-auth"),
  ),
});

/**
 * The staff app-auth installation's own secret (code and rate-limit hashes): at least 32 characters,
 * never `AUTH_SECRET` or `CUSTOMER_AUTH_SECRET` (one key per system). Required when
 * `STAFF_AUTH_MODE=app-auth`; the platform refuses to start staff sign-in without it.
 */
export const staffAppAuthEnv = z.object({
  ...staffAuthModeEnv.shape,
  STAFF_AUTH_SECRET: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.string().min(32).optional().describe("@asafarim/app-auth secret for staff (≥32 chars)"),
  ),
});

export const appEnv = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  LOG_LEVEL: z.enum(["trace", "debug", "info", "warn", "error", "fatal"]).default("info"),
});

export const cryptoEnv = z.object({
  KMS_KEY_ID: z.string().optional().describe("Cloud KMS key ID for envelope encryption"),
  ENCRYPTION_KEY: z
    .string()
    .length(64)
    .optional()
    .describe("32-byte hex key for local dev (never production)"),
});

export const observabilityEnv = z.object({
  // classified not-sensitive (D-023), so it must not carry a login: credentials go in headers
  OTEL_EXPORTER_OTLP_ENDPOINT: z
    .string()
    .url()
    .refine((value) => {
      try {
        const { username, password } = new URL(value);
        return username === "" && password === "";
      } catch {
        return true; // not a URL at all: the url() check above reports it, readably
      }
    }, "must not contain a username or password")
    .optional(),
  SENTRY_DSN: z.string().url().optional(),
});

/** Audit module (T-006): keyed hash of IP / user agent. Runtime-only secret (D-023); KMS-wrapped in B-04. */
export const auditEnv = z.object({
  AUDIT_HMAC_KEY: z.string().min(32).describe("HMAC key for audit ip/ua hashes (≥32 chars)"),
});

export const featureFlagsEnv = z.object({
  NEXT_PUBLIC_FEATURE_PRESCRIPTION_RESERVATIONS: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  /**
   * The EU common logo linked to the FAMHP list (igs-pharma#104). Stays `false` until the pharmacy
   * is registered: showing it earlier would be a false claim.
   */
  NEXT_PUBLIC_FEATURE_EU_COMMON_LOGO: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  /**
   * Customer accounts (igs-pharma#114, D-044): sign-up, sign-in and the account area of the storefront.
   * Strictly `true` or `false`; off, the customer `/api/auth` routes answer 404 and the links are hidden.
   */
  NEXT_PUBLIC_FEATURE_CUSTOMER_ACCOUNTS: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  /**
   * The storefront cart (igs-pharma#116): the "Add to cart" button, the cart page and the header
   * link. Strictly `true` or `false`; off, the cart page answers 404 and the button stays disabled.
   */
  NEXT_PUBLIC_FEATURE_CART: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  /**
   * Home delivery by Sendcloud at the checkout (igs-pharma#202): the delivery step with its address, and
   * its cost on the product page, the cart and the checkout. Off by default and strictly `true` or
   * `false`: off, the shop takes pickup orders only, as before. Switch it on only once the whole
   * delivery chain (labels, tracking mail, the delivered and returned states) is live, or a delivery
   * order would be handled as a pickup. Needs the cart.
   */
  NEXT_PUBLIC_FEATURE_HOME_DELIVERY: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  /**
   * Invoices on request (igs-pharma#309): "Ask for an invoice" on a paid order's page, and issuing one
   * from the back-office. Off by default and strictly `true` or `false`. Switch it on only once the
   * accountant confirmed that the shop itself may issue invoices, and in which series (#238, 6.2).
   * Off, documents already issued stay readable and a refund still gets its credit note.
   */
  NEXT_PUBLIC_FEATURE_INVOICES: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  /**
   * Invoices for Belgian companies, sent over Peppol (igs-pharma#311). Off by default and strictly
   * `true` or `false`; needs `NEXT_PUBLIC_FEATURE_INVOICES` and `PEPPOL_ACCESS_POINT`, or the apps
   * refuse to start. Off, documents already issued are still sent, and a refund still gets its credit
   * note.
   */
  NEXT_PUBLIC_FEATURE_COMPANY_INVOICES: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
});

/**
 * CSP violation reporting (T-013): `on|off`; unset → on in production only (Next's dev overlay
 * produces known violations). Resolve with `cspReportingEnabled()`.
 */
export const cspEnv = z.object({
  // empty (`CSP_REPORTING=` in .env) counts as unset
  CSP_REPORTING: z.preprocess((v) => (v === "" ? undefined : v), z.enum(["on", "off"]).optional()),
});

/** Whether the apps send report-uri / report-to and Reporting-Endpoints. */
export function cspReportingEnabled(
  env: Pick<z.output<typeof appEnv>, "NODE_ENV"> & z.output<typeof cspEnv>,
): boolean {
  return env.CSP_REPORTING ? env.CSP_REPORTING === "on" : env.NODE_ENV === "production";
}

/**
 * Storefront settings (igs-pharma#103): the on-hand at or below which a product shows as `low`
 * (above 0). Parsed by the storefront's composition root and passed to the storefront module (modules
 * do not read the environment). Whole number 0–50; unset = the module default (inventory's `DEFAULT_LOW_STOCK`).
 */
export const storefrontEnv = z.object({
  STOREFRONT_LOW_STOCK_THRESHOLD: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.coerce.number().int().min(0).max(50).optional(),
  ),
  /**
   * How long the storefront keeps the "What's new" promo it read (igs-pharma#268), in seconds, 1–300;
   * unset = 120. The smoke run sets 1 so a promo it seeds shows at once.
   */
  PROMO_CACHE_SECONDS: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.coerce.number().int().min(1).max(300).optional(),
  ),
});

/**
 * Component gallery at platform `/dev/ui` (T-017): `on|off`; unset → on outside production only.
 * Production images never set it; the smoke/axe run sets `on` to test the production build.
 */
export const uiGalleryEnv = z.object({
  UI_GALLERY: z.preprocess((v) => (v === "" ? undefined : v), z.enum(["on", "off"]).optional()),
});

/**
 * Which deployment this is (igs-pharma#197, milestone 5.2): `staging|production`. The back-office
 * shows a "Staging" badge only when it is exactly `staging`: unset or anything else shows nothing,
 * so production never carries the badge by mistake. Not a secret.
 */
export const deployStageEnv = z.object({
  DEPLOY_STAGE: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.enum(["staging", "production"]).optional(),
  ),
});

/** Whether this deployment is staging (the back-office badge). */
export const isStaging = (env: z.output<typeof deployStageEnv>): boolean =>
  env.DEPLOY_STAGE === "staging";

/** Whether platform serves `/dev/ui` (otherwise it is a 404). */
export function uiGalleryEnabled(
  env: Pick<z.output<typeof appEnv>, "NODE_ENV"> & z.output<typeof uiGalleryEnv>,
): boolean {
  return env.UI_GALLERY ? env.UI_GALLERY === "on" : env.NODE_ENV !== "production";
}

/**
 * Storefront gate (igs-pharma#46, IGS-D4): `coming-soon|off`. With `coming-soon`, `apps/web` answers
 * every page with a static "coming soon" page (noindex). Unset → `coming-soon` in production, so a
 * deployed storefront is closed until someone opens it on purpose (fail closed); `off` elsewhere.
 */
export const siteGateEnv = z.object({
  SITE_GATE: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.enum(["coming-soon", "off"]).optional(),
  ),
});

/**
 * The preview of the storefront before it opens: `on` (the default) lets every visitor use the shop
 * up to payment (the Opening-soon page once a week); `off` shows the Opening-soon page for every page.
 */
export const guestPreviewEnv = z.object({
  GUEST_PREVIEW: z.preprocess((v) => (v === "" ? undefined : v), z.enum(["on", "off"]).optional()),
});

/** Whether the storefront is closed behind the "coming soon" page. */
export function siteGateEnabled(
  env: Pick<z.output<typeof appEnv>, "NODE_ENV"> & z.output<typeof siteGateEnv>,
): boolean {
  return env.SITE_GATE ? env.SITE_GATE === "coming-soon" : env.NODE_ENV === "production";
}

/**
 * The launch check (igs-pharma#238): `enforce|report`. With `enforce`, `SITE_GATE=off` is refused
 * while anything the owner still has to answer blocks the opening (`launch.ts`): the storefront
 * stays behind the "coming soon" page and the refusal is logged as an error. With `report` the gate
 * opens as configured and the missing items are logged as an error instead (an internal demo, the
 * CI smoke run). Unset → `enforce` in production, `report` elsewhere (fail closed).
 */
export const launchCheckEnv = z.object({
  LAUNCH_CHECK: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.enum(["enforce", "report"]).optional(),
  ),
});

/** Whether a missing launch item keeps the storefront closed even when `SITE_GATE=off`. */
export function launchCheckEnforced(
  env: Pick<z.output<typeof appEnv>, "NODE_ENV"> & z.output<typeof launchCheckEnv>,
): boolean {
  return env.LAUNCH_CHECK ? env.LAUNCH_CHECK === "enforce" : env.NODE_ENV === "production";
}

/**
 * Synthetic catalogue seed (igs-pharma#50): `node dist/seed-catalog.js` loads fake products. It runs
 * only when `NODE_ENV=development` is set explicitly, or with `IGS_ALLOW_SYNTHETIC_SEED=1` (staging
 * runs the production image, so the operator opts in there on purpose; never on the live shop). A
 * missing `NODE_ENV` refuses: unlike `appEnv`, this schema has no development default.
 */
export const syntheticSeedEnv = z.object({
  NODE_ENV: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.enum(["development", "test", "production"]).optional(),
  ),
  IGS_ALLOW_SYNTHETIC_SEED: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.enum(["1"]).optional(),
  ),
});

/** Whether the synthetic seed may run in this environment. */
export function syntheticSeedAllowed(env: z.output<typeof syntheticSeedEnv>): boolean {
  return env.NODE_ENV === "development" || env.IGS_ALLOW_SYNTHETIC_SEED === "1";
}

/** Whether two connection strings log in as the same database user (query strings and the like do not count). */
function sameLogin(a: string, b: string): boolean {
  try {
    return decodeURIComponent(new URL(a).username) === decodeURIComponent(new URL(b).username);
  } catch {
    return a === b;
  }
}

/**
 * The connection string an operator entry (migrate, bootstrap-owner, seed-catalog) must use. In
 * production `DATABASE_MIGRATE_URL` is required and must log in as a different user than `DATABASE_URL`
 * (the runtime DSN), so these entries can never silently run under the runtime role or the other way round.
 * Elsewhere it falls back to `DATABASE_URL`, so a single local database keeps working.
 */
export function migrateDsn(input: NodeJS.ProcessEnv = process.env): string {
  const env = parseEnvFor(
    appEnv.extend(migrateEnv.shape).extend({ DATABASE_URL: z.string().url().optional() }),
    input,
  );
  const migrate = env.DATABASE_MIGRATE_URL;
  if (env.NODE_ENV === "production") {
    if (!migrate) {
      throw new Error(
        "DATABASE_MIGRATE_URL is not set: this entry needs the administrative database role, not the runtime DATABASE_URL.",
      );
    }
    if (env.DATABASE_URL && sameLogin(migrate, env.DATABASE_URL)) {
      throw new Error(
        "DATABASE_MIGRATE_URL must use a different database user than DATABASE_URL: the runtime role must never run migrations.",
      );
    }
    return migrate;
  }
  const dsn = migrate ?? env.DATABASE_URL;
  if (!dsn) throw new Error("DATABASE_MIGRATE_URL (or DATABASE_URL in development) is not set.");
  return dsn;
}

/**
 * Makes the rest of the process (the kernel's database client, pg-boss) use the migrate DSN: the
 * operator entries call it first. `DATABASE_URL` is overwritten for this process only.
 */
export function adoptMigrateDsn(input: NodeJS.ProcessEnv = process.env): void {
  input["DATABASE_URL"] = migrateDsn(input);
}

/** Full set used by `web` / `platform` (and `getEnv()`). */
export const envSchema = z.object({
  ...dbEnv.shape,
  ...authEnv.shape,
  ...customerAppAuthEnv.shape,
  ...staffAppAuthEnv.shape,
  ...appEnv.shape,
  ...cryptoEnv.shape,
  ...observabilityEnv.shape,
  ...featureFlagsEnv.shape,
  ...cspEnv.shape,
  ...uiGalleryEnv.shape,
  ...siteGateEnv.shape,
  ...guestPreviewEnv.shape,
  ...launchCheckEnv.shape,
});

/**
 * Outgoing account mail (igs-pharma#114): read by the WORKER only, the one process that talks to a mail
 * server (D-019). Optional at boot: a missing value makes the mail job fail and retry
 * (`mail.not_configured`) instead of stopping the worker's other jobs.
 */
export const mailEnv = z.object({
  /** `smtp://host:port` or `smtps://user:password@host:port`; it can carry a password. */
  SMTP_URL: z.preprocess((v) => (v === "" ? undefined : v), z.string().url().optional()),
  /** The From header, e.g. `IGS-Pharma <no-reply@example.be>`. */
  MAIL_FROM: z.preprocess((v) => (v === "" ? undefined : v), z.string().min(3).max(200).optional()),
});

/**
 * Online payment through Mollie (igs-pharma#116, D-045): read by the storefront's route handlers and
 * the worker only (D-019: never inside a command). Both optional: without a key the shop takes
 * orders but offers no payment, and the reconciliation job only expires unpaid orders.
 */
export const paymentsEnv = z.object({
  /** `test_…` on staging, `live_…` in production; a secret (it can move money). */
  MOLLIE_API_KEY: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z
      .string()
      .regex(/^(test|live)_[A-Za-z0-9]{20,}$/, "a Mollie API key (test_… or live_…)")
      .optional(),
  ),
  /**
   * The public https origin Mollie calls back (`<origin>/api/webhooks/mollie`); unset, payments are
   * still created and the worker's reconciliation picks up their status instead.
   */
  MOLLIE_WEBHOOK_BASE_URL: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.string().url().startsWith("https://", "Mollie calls https only").optional(),
  ),
});

/**
 * Sending companies' e-invoices over Peppol (igs-pharma#311): the provider the worker sends through.
 * `fake` sends nothing and is for tests, local work and staging; the real one is added once the owner
 * has chosen it. Optional: without one the switch must be off (`assertCompanyInvoicesReady`).
 */
export const peppolEnv = z.object({
  PEPPOL_ACCESS_POINT: z.preprocess((v) => (v === "" ? undefined : v), z.enum(["fake"]).optional()),
});

const optionalText = (schema: z.ZodString) =>
  z.preprocess((v) => (v === "" ? undefined : v), schema.optional());

/**
 * Home-delivery labels through Sendcloud (igs-pharma#202, D-019): read by the worker (labels,
 * cancellations, tracking) and the back-office's label route handler only, never inside a command.
 * All optional: without the key pair and the shipping method, a packed delivery order waits for its
 * label (`requested`) and staff see that Sendcloud is not set up.
 */
export const shippingEnv = z.object({
  /** The integration's public key; with the secret key it makes labels, which cost money. */
  SENDCLOUD_PUBLIC_KEY: optionalText(z.string().min(8).max(200)),
  SENDCLOUD_SECRET_KEY: optionalText(z.string().min(8).max(200)),
  /** The Sendcloud shipping method labels are made with (Sendcloud's `shipment.id`). */
  SENDCLOUD_SHIPPING_METHOD_ID: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.coerce.number().int().min(1).max(1_000_000_000).optional(),
  ),
  /** The weight announced for every parcel; the shipping method's weight range must cover it. */
  SENDCLOUD_PARCEL_WEIGHT_GRAMS: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.coerce.number().int().min(1).max(30_000).default(1_000),
  ),
});

/**
 * The weekly SAM import (igs-pharma#237): read by the WORKER only, which downloads the official
 * medicines export outside any command (D-019). All optional: without `SAM_EXPORT_URL` the job is
 * not scheduled (a boot warning); without OTC codes every pack counts as on prescription.
 */
export const samImportEnv = z.object({
  /**
   * The https address of the full SAM v2 export ZIP. Server setting only, never in git: treated as
   * a secret in case it ever carries a token.
   */
  SAM_EXPORT_URL: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.string().url().startsWith("https://", "the SAM export is downloaded over https").optional(),
  ),
  /**
   * The SAM `DeliveryModus` codes that mean "no prescription", comma-separated. Fail closed: a pack
   * is imported only when its code is listed. Confirm the codes with `sam-import --dry-run` first.
   */
  SAM_OTC_DELIVERY_MODUS_CODES: z.preprocess(
    (v) => (v === undefined || v === "" ? "" : v),
    z
      .string()
      .transform((v) =>
        v
          .split(",")
          .map((code) => code.trim())
          .filter((code) => code !== ""),
      )
      .pipe(z.array(z.string().regex(/^[A-Za-z0-9_./-]{1,32}$/)).max(50)),
  ),
  /** The largest export the worker downloads (bytes); a bigger one is refused. */
  SAM_EXPORT_MAX_BYTES: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.coerce.number().int().min(1_000_000).max(20_000_000_000).default(2_000_000_000),
  ),
});

/**
 * What an app needs to know at startup of the invoices for companies: the switch and what it takes.
 * Not part of `envSchema`: only `assertCompanyInvoicesReady` reads it.
 */
export const companyInvoicesEnv = z.object({
  NEXT_PUBLIC_FEATURE_INVOICES: featureFlagsEnv.shape.NEXT_PUBLIC_FEATURE_INVOICES,
  NEXT_PUBLIC_FEATURE_COMPANY_INVOICES: featureFlagsEnv.shape.NEXT_PUBLIC_FEATURE_COMPANY_INVOICES,
  ...peppolEnv.shape,
  ...deployStageEnv.shape,
});

/**
 * Refuses to start with invoices for companies switched on and no way to send them (igs-pharma#311):
 * the law wants such an invoice sent, so none may be issued. Every process calls it at startup. The
 * fake provider is refused on the live shop (`DEPLOY_STAGE=production`; the launch check also refuses
 * it wherever the stage is not `staging`).
 */
export function assertCompanyInvoicesReady(input: NodeJS.ProcessEnv = process.env): void {
  const env = parseEnvFor(companyInvoicesEnv, input);
  if (!env.NEXT_PUBLIC_FEATURE_COMPANY_INVOICES) return;
  const refuse = (what: string): never => {
    throw new Error(`NEXT_PUBLIC_FEATURE_COMPANY_INVOICES is on, but ${what}`);
  };
  if (!env.NEXT_PUBLIC_FEATURE_INVOICES) refuse("NEXT_PUBLIC_FEATURE_INVOICES is off.");
  if (!env.PEPPOL_ACCESS_POINT) {
    refuse("PEPPOL_ACCESS_POINT is not set: a company's invoice could not be sent.");
  }
  if (env.PEPPOL_ACCESS_POINT === "fake" && env.DEPLOY_STAGE === "production") {
    refuse("PEPPOL_ACCESS_POINT is the fake one, which sends nothing.");
  }
}

/** What the worker needs: no `AUTH_*`, no feature flags. */
export const workerEnv = z.object({
  // igs-pharma#298: the shop links of the mails the worker sends on its own (the welcome mail)
  STOREFRONT_URL: authEnv.shape.STOREFRONT_URL,
  ...customerAuthModeEnv.shape,
  ...staffAuthModeEnv.shape,
  ...mailEnv.shape,
  ...samImportEnv.shape,
  ...paymentsEnv.shape,
  ...shippingEnv.shape,
  ...peppolEnv.shape,
  ...dbEnv.shape,
  ...appEnv.shape,
  ...cryptoEnv.shape,
  ...observabilityEnv.shape,
});

export type Env = z.infer<typeof envSchema>;

/**
 * Call once at process startup. Throws on invalid config with a human-readable message.
 * Use the returned object everywhere — never access process.env directly.
 */
export function parseEnv(input: NodeJS.ProcessEnv = process.env): Env {
  return parseEnvFor(envSchema, input);
}

/** Parses `input` against any composed schema; same readable error as `parseEnv`. */
export function parseEnvFor<S extends z.ZodType>(
  schema: S,
  input: NodeJS.ProcessEnv = process.env,
): z.output<S> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  return result.data;
}

// Singleton for use in Next.js apps (called in next.config.ts)
let _env: Env | undefined;
export function getEnv(): Env {
  if (!_env) _env = parseEnv();
  return _env;
}
