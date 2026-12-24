/**
 * Which environment variables are secrets (igs-pharma#96, D-023). The ONE place that says so, next
 * to the schema in `env.ts`: every variable the schema declares is listed here, either `sensitive`
 * (a credential, a key, or a connection string that can carry one) or `not-sensitive`.
 *
 * `tools/ci/check-image-secrets.sh` checks every `sensitive` name against a final image's history
 * and ENV. `env-sensitivity.test.ts` fails when a variable is added to `env.ts` without being
 * classified here, and when a `sensitive` name is missing from the script. Names only: nothing in
 * this file or its test may hold a real value.
 */
export const ENV_SENSITIVITY = {
  // database
  DATABASE_URL: "sensitive", // carries the runtime login's password
  DATABASE_MIGRATE_URL: "sensitive", // carries the migrator login's password
  DATABASE_MAX_CONNECTIONS: "not-sensitive",
  DATABASE_SSL: "not-sensitive",
  DATABASE_SSL_CA: "not-sensitive", // a public CA certificate
  // authentication and audit
  AUTH_SECRET: "sensitive",
  AUTH_URL: "not-sensitive", // the public address of the app
  CUSTOMER_AUTH_MODE: "not-sensitive",
  CUSTOMER_AUTH_SECRET: "sensitive", // hashes sign-in codes and rate-limit keys
  STAFF_AUTH_MODE: "not-sensitive",
  STAFF_AUTH_SECRET: "sensitive", // hashes the staff enrolment codes and rate-limit keys
  AUDIT_HMAC_KEY: "sensitive",
  // outgoing mail (igs-pharma#114)
  SMTP_URL: "sensitive", // can carry the mail server password
  MOLLIE_API_KEY: "sensitive", // can create payments and refunds
  MOLLIE_WEBHOOK_BASE_URL: "not-sensitive",
  // home delivery labels (igs-pharma#202)
  SENDCLOUD_PUBLIC_KEY: "sensitive", // half of the key pair that makes labels (they cost money)
  SENDCLOUD_SECRET_KEY: "sensitive",
  SENDCLOUD_SHIPPING_METHOD_ID: "not-sensitive",
  SENDCLOUD_PARCEL_WEIGHT_GRAMS: "not-sensitive",
  // the SAM import (igs-pharma#237)
  SAM_EXPORT_URL: "sensitive", // a download address could carry a token: never baked or committed
  SAM_OTC_DELIVERY_MODUS_CODES: "not-sensitive",
  SAM_EXPORT_MAX_BYTES: "not-sensitive",
  MAIL_FROM: "not-sensitive",
  // crypto
  ENCRYPTION_KEY: "sensitive",
  KMS_KEY_ID: "sensitive", // names the key that wraps the data keys
  // observability
  SENTRY_DSN: "sensitive", // lets anyone send events to the project
  OTEL_EXPORTER_OTLP_ENDPOINT: "not-sensitive",
  LOG_LEVEL: "not-sensitive",
  // behaviour switches
  NODE_ENV: "not-sensitive",
  NEXT_PUBLIC_FEATURE_PRESCRIPTION_RESERVATIONS: "not-sensitive",
  NEXT_PUBLIC_FEATURE_EU_COMMON_LOGO: "not-sensitive",
  NEXT_PUBLIC_FEATURE_CUSTOMER_ACCOUNTS: "not-sensitive",
  NEXT_PUBLIC_FEATURE_CART: "not-sensitive",
  NEXT_PUBLIC_FEATURE_HOME_DELIVERY: "not-sensitive",
  NEXT_PUBLIC_FEATURE_INVOICES: "not-sensitive",
  NEXT_PUBLIC_FEATURE_COMPANY_INVOICES: "not-sensitive",
  PEPPOL_ACCESS_POINT: "not-sensitive", // which provider, never its key
  STOREFRONT_URL: "not-sensitive",
  PROMO_CACHE_SECONDS: "not-sensitive",
  BACK_OFFICE_URL: "not-sensitive",
  CSP_REPORTING: "not-sensitive",
  UI_GALLERY: "not-sensitive",
  DEPLOY_STAGE: "not-sensitive", // staging | production: the back-office badge
  SITE_GATE: "not-sensitive",
  GUEST_PREVIEW: "not-sensitive", // off: every page is the Opening-soon page, no preview
  LAUNCH_CHECK: "not-sensitive", // enforce | report: whether a missing launch item keeps the shop closed (#238)
  STOREFRONT_LOW_STOCK_THRESHOLD: "not-sensitive",
  IGS_ALLOW_SYNTHETIC_SEED: "not-sensitive",
} as const satisfies Record<string, "sensitive" | "not-sensitive">;

export type EnvName = keyof typeof ENV_SENSITIVITY;

/** The names of the `sensitive` variables. */
export const SENSITIVE_ENV_NAMES: readonly EnvName[] = (
  Object.keys(ENV_SENSITIVITY) as EnvName[]
).filter((name) => ENV_SENSITIVITY[name] === "sensitive");

/** One server setting as the back-office's settings page lists it: never its value. */
export interface EnvPresence {
  readonly name: EnvName;
  readonly sensitive: boolean;
  /** The variable holds a non-blank value in this process. */
  readonly set: boolean;
}

/**
 * Which classified variables this process holds (the back-office's settings page). Only whether
 * each one is set, never its value: a secret's presence is safe to show, its value never is. A
 * blank value counts as unset, as the schemas in `env.ts` treat it.
 */
export function envPresence(
  input: Readonly<Record<string, string | undefined>> = process.env,
): readonly EnvPresence[] {
  return (Object.keys(ENV_SENSITIVITY) as EnvName[]).map((name) => ({
    name,
    sensitive: ENV_SENSITIVITY[name] === "sensitive",
    set: (input[name] ?? "").trim() !== "",
  }));
}
