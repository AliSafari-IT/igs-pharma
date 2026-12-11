import { newId } from "@igs/db/ids";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  customType,
  integer,
  pgSchema,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const promo = pgSchema("promo");

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

/**
 * An uploaded promo video (igs-pharma#268). The smallest safe store: the bytes live in Postgres (a
 * handful of clips, 50 MB at most each, backed up with everything else), served by an app route with
 * range support and an immutable URL. `content_type` is what the server sniffed from the bytes, never
 * what the browser said. Moving to object storage later changes this table and the two read routes only.
 */
export const promoMedia = promo.table(
  "media",
  {
    id: uuid("id")
      .primaryKey()
      .$defaultFn(() => newId()),
    contentType: text("content_type").notNull(),
    byteSize: integer("byte_size").notNull(),
    sha256: text("sha256").notNull(),
    data: bytea("data").notNull(),
    createdByType: text("created_by_type").notNull(),
    createdById: text("created_by_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check(
      "media_type_check",
      sql`${t.contentType} IN ('video/mp4', 'video/webm', 'video/quicktime')`,
    ),
    check("media_size_check", sql`${t.byteSize} BETWEEN 1 AND 52428800`),
  ],
);

/**
 * One promo per audience (`storefront` now; a back-office audience can be added later without a new
 * table). Off by default. `content_version` is what visitors remember having seen: "Show again to
 * everyone" bumps it. `rev` is the optimistic-concurrency version of the row (every save bumps it).
 */
export const promos = promo.table(
  "promos",
  {
    id: uuid("id")
      .primaryKey()
      .$defaultFn(() => newId()),
    audience: text("audience").notNull(),
    enabled: boolean("enabled").notNull().default(false),
    contentVersion: integer("content_version").notNull().default(1),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    /** The video for every language that has no video of its own. */
    defaultMediaId: uuid("default_media_id").references(() => promoMedia.id),
    /** A site path (`/products`) or an `https://` link; "" for none. */
    linkUrl: text("link_url").notNull().default(""),
    rev: integer("rev").notNull().default(1),
    updatedByType: text("updated_by_type").notNull(),
    updatedById: text("updated_by_id").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("promos_audience_idx").on(t.audience),
    check("promos_audience_check", sql`${t.audience} IN ('storefront')`),
    check("promos_versions_check", sql`${t.contentVersion} >= 1 AND ${t.rev} >= 1`),
    check(
      "promos_window_check",
      sql`${t.startsAt} IS NULL OR ${t.endsAt} IS NULL OR ${t.endsAt} > ${t.startsAt}`,
    ),
    check("promos_link_length_check", sql`length(${t.linkUrl}) <= 500`),
  ],
);

/** The words per language, and an optional video of that language's own. */
export const promoTexts = promo.table(
  "texts",
  {
    promoId: uuid("promo_id")
      .notNull()
      .references(() => promos.id, { onDelete: "cascade" }),
    locale: text("locale").notNull(),
    title: text("title").notNull().default(""),
    body: text("body").notNull().default(""),
    buttonText: text("button_text").notNull().default(""),
    mediaId: uuid("media_id").references(() => promoMedia.id),
  },
  (t) => [
    primaryKey({ columns: [t.promoId, t.locale] }),
    check("texts_locale_check", sql`${t.locale} IN ('nl', 'fr', 'de', 'en')`),
    check(
      "texts_lengths_check",
      sql`length(${t.title}) <= 120 AND length(${t.body}) <= 400 AND length(${t.buttonText}) <= 40`,
    ),
  ],
);
