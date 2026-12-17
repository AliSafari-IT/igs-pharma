import { newId } from "@igs/db/ids";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgSchema,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * The back-office e-mail centre (igs-pharma#298), Postgres schema `messaging` (D-001). Templates are
 * edited by staff; a campaign sends one template to an audience; a delivery is ONE mail to ONE
 * customer, the worker's unit of work and the proof of what was sent. Addresses are never stored
 * here: a delivery points at `identity.users` and the address is read when the mail is sent.
 */
export const messaging = pgSchema("messaging");

const id = () =>
  uuid("id")
    .primaryKey()
    .$defaultFn(() => newId());

const oneOf = (column: string, values: readonly string[]) =>
  sql.raw(`${column} IN (${values.map((v) => `'${v}'`).join(", ")})`);

export const TEMPLATE_CATEGORIES = ["system", "service", "promotional", "newsletter"] as const;
export const CAMPAIGN_STATUSES = ["scheduled", "sending", "sent", "cancelled"] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];
export const CAMPAIGN_AUDIENCES = ["addresses", "all_customers", "test"] as const;
export type CampaignAudience = (typeof CAMPAIGN_AUDIENCES)[number];
export const DELIVERY_STATUSES = ["pending", "sent", "skipped", "failed"] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];
/** Why a delivery was not sent. */
export const SKIP_REASONS = [
  "inactive",
  "no_consent",
  "template_off",
  "cancelled",
  "reserved_address",
] as const;
export type SkipReason = (typeof SKIP_REASONS)[number];

/**
 * A mail template. `system_key` marks the templates sent by an event (`welcome`): seeded, never
 * deleted, their category fixed. `rev` is the optimistic-concurrency version (every save bumps it).
 */
export const templates = messaging.table(
  "templates",
  {
    id: id(),
    systemKey: text("system_key"),
    category: text("category").notNull(),
    name: text("name").notNull(),
    /** Off: a system template is not sent; any other cannot be used for a new campaign. */
    enabled: boolean("enabled").notNull().default(true),
    archived: boolean("archived").notNull().default(false),
    rev: integer("rev").notNull().default(1),
    updatedByType: text("updated_by_type").notNull(),
    updatedById: text("updated_by_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("templates_system_key_idx").on(t.systemKey),
    check("templates_category_check", oneOf("category", TEMPLATE_CATEGORIES)),
    check("templates_system_check", sql`(${t.systemKey} IS NULL) = (${t.category} <> 'system')`),
    check("templates_name_check", sql`length(${t.name}) BETWEEN 1 AND 120`),
    check("templates_rev_check", sql`${t.rev} >= 1`),
  ],
);

/** The words of a template in one language. */
export const templateTexts = messaging.table(
  "template_texts",
  {
    templateId: uuid("template_id")
      .notNull()
      .references(() => templates.id, { onDelete: "cascade" }),
    locale: text("locale").notNull(),
    subject: text("subject").notNull().default(""),
    preheader: text("preheader").notNull().default(""),
    heading: text("heading").notNull().default(""),
    body: text("body").notNull().default(""),
    buttonText: text("button_text").notNull().default(""),
    buttonUrl: text("button_url").notNull().default(""),
  },
  (t) => [
    primaryKey({ columns: [t.templateId, t.locale] }),
    check("template_texts_locale_check", sql`${t.locale} IN ('nl', 'fr', 'de', 'en')`),
    check(
      "template_texts_lengths_check",
      sql`length(${t.subject}) <= 150 AND length(${t.preheader}) <= 150 AND length(${t.heading}) <= 150 AND length(${t.body}) <= 5000 AND length(${t.buttonText}) <= 40 AND length(${t.buttonUrl}) <= 500`,
    ),
  ],
);

/**
 * One send of a template to an audience, now or at `scheduled_at`. Each mail is rendered from the
 * template as it is when that mail goes out, so a typo fixed during a send reaches the remaining
 * recipients. The recipients are chosen when the campaign is made (its deliveries); the sent,
 * skipped and failed counts are read from the deliveries.
 */
export const campaigns = messaging.table(
  "campaigns",
  {
    id: id(),
    templateId: uuid("template_id")
      .notNull()
      .references(() => templates.id),
    audience: text("audience").notNull(),
    status: text("status").notNull(),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }).notNull(),
    /** The webshop's origin when the campaign was made: its links and the unsubscribe link. */
    shopUrl: text("shop_url"),
    recipients: integer("recipients").notNull().default(0),
    /** Addresses in the list that belong to no active customer (counted, never stored). */
    unknownAddresses: integer("unknown_addresses").notNull().default(0),
    createdByType: text("created_by_type").notNull(),
    createdById: text("created_by_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  },
  (t) => [
    index("campaigns_due_idx").on(t.status, t.scheduledAt),
    index("campaigns_created_idx").on(t.createdAt),
    check("campaigns_status_check", oneOf("status", CAMPAIGN_STATUSES)),
    check("campaigns_audience_check", oneOf("audience", CAMPAIGN_AUDIENCES)),
    check("campaigns_counts_check", sql`${t.recipients} >= 0 AND ${t.unknownAddresses} >= 0`),
  ],
);

/**
 * One mail to one customer: of a campaign, or (`campaign_id` NULL) a system mail, at most one per
 * customer and system template (the welcome mail is sent once).
 */
export const deliveries = messaging.table(
  "deliveries",
  {
    id: id(),
    campaignId: uuid("campaign_id").references(() => campaigns.id),
    templateId: uuid("template_id")
      .notNull()
      .references(() => templates.id),
    // `identity.users.id`; no cross-schema foreign key (D-001): a gone user's mail is skipped
    userId: uuid("user_id").notNull(),
    status: text("status").notNull().default("pending"),
    skipReason: text("skip_reason"),
    /** Send attempts so far; the worker gives up (`failed`) after three. */
    attempts: integer("attempts").notNull().default(0),
    /** When a worker claimed it (a lease): a claim older than ten minutes may be taken again. */
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("deliveries_campaign_user_idx")
      .on(t.campaignId, t.userId)
      .where(sql`campaign_id IS NOT NULL`),
    uniqueIndex("deliveries_system_user_idx")
      .on(t.templateId, t.userId)
      .where(sql`campaign_id IS NULL`),
    index("deliveries_pending_idx").on(t.campaignId, t.status),
    index("deliveries_user_idx").on(t.userId),
    check("deliveries_status_check", oneOf("status", DELIVERY_STATUSES)),
    check("deliveries_skip_check", sql`(${t.status} = 'skipped') = (${t.skipReason} IS NOT NULL)`),
    check(
      "deliveries_skip_reason_check",
      sql`skip_reason IS NULL OR ${oneOf("skip_reason", SKIP_REASONS)}`,
    ),
  ],
);
