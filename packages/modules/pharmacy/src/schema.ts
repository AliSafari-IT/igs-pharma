import type { OpeningWeek } from "@igs/config";
import { newId } from "@igs/db/ids";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  integer,
  jsonb,
  pgSchema,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const pharmacy = pgSchema("pharmacy");

/**
 * The pharmacy's public details (igs-pharma#259, #104): the identity block of the storefront footer,
 * the "find your pharmacy" panel, the checkout and the app. ONE row (`key = 'pharmacy'`), set by the
 * owner on the back-office's "Pharmacy details" page; with no row the shop shows the stand-ins in code
 * (`PHARMACY_IDENTITY`). Nothing here is secret: a Belgian pharmacy site must publish all of it.
 */
export const pharmacyDetails = pharmacy.table(
  "details",
  {
    key: text("key").primaryKey().default("pharmacy"),
    name: text("name").notNull(),
    legalName: text("legal_name").notNull(),
    street: text("street").notNull(),
    postalCode: text("postal_code").notNull(),
    city: text("city").notNull(),
    phone: text("phone").notNull(),
    email: text("email").notNull(),
    pharmacistTitular: text("pharmacist_titular").notNull(),
    authorisationNumber: text("authorisation_number").notNull(),
    vatNumber: text("vat_number").notNull(),
    /** The regular week (igs-pharma#262); `null` until the owner enters it. Validated by the command. */
    openingWeek: jsonb("opening_week").$type<OpeningWeek>(),
    /** An optional note under the opening hours, per language ("" for none). */
    openingNoteNl: text("opening_note_nl").notNull().default(""),
    openingNoteFr: text("opening_note_fr").notNull().default(""),
    openingNoteDe: text("opening_note_de").notNull().default(""),
    openingNoteEn: text("opening_note_en").notNull().default(""),
    /** The owner confirmed every value is real: the placeholder note goes and the launch check passes. */
    confirmed: boolean("confirmed").notNull().default(false),
    /** Bumped by one on every change. */
    version: integer("version").notNull().default(1),
    updatedByType: text("updated_by_type").notNull(),
    updatedById: text("updated_by_id").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check("details_key_check", sql`${t.key} = 'pharmacy'`),
    check("details_version_check", sql`${t.version} >= 1`),
    // the last line of defence: the command validates every field first (`validatePharmacyDetails`)
    check(
      "details_lengths_check",
      sql`length(${t.name}) BETWEEN 1 AND 100 AND length(${t.legalName}) BETWEEN 1 AND 200 AND length(${t.street}) BETWEEN 1 AND 200 AND length(${t.postalCode}) BETWEEN 1 AND 100 AND length(${t.city}) BETWEEN 1 AND 100 AND length(${t.phone}) BETWEEN 1 AND 100 AND length(${t.email}) BETWEEN 1 AND 254 AND length(${t.pharmacistTitular}) BETWEEN 1 AND 200 AND length(${t.authorisationNumber}) BETWEEN 1 AND 100 AND length(${t.vatNumber}) BETWEEN 1 AND 100 AND length(${t.openingNoteNl}) <= 200 AND length(${t.openingNoteFr}) <= 200 AND length(${t.openingNoteDe}) <= 200 AND length(${t.openingNoteEn}) <= 200`,
    ),
    check(
      "details_opening_week_check",
      sql`${t.openingWeek} IS NULL OR jsonb_typeof(${t.openingWeek}) = 'object'`,
    ),
  ],
);

/**
 * The shop's legal texts (terms, privacy, cookies), versioned. One row per version of a document,
 * the four languages together, so a version is always complete and consistent across languages.
 *
 * - `draft`: being written; at most one per document; edited in place (`rev` guards concurrent edits).
 * - `published`: the text the shop shows; at most one per document.
 * - `superseded`: a former published version. Kept for good: it is what customers saw (and agreed to)
 *   until the next one was published. Published and superseded rows are never changed or deleted.
 *
 * With no published row the shop shows the built-in draft text in code (`LEGAL_DEFAULTS`).
 */
export const legalDocumentVersions = pharmacy.table(
  "legal_document_versions",
  {
    id: uuid("id")
      .primaryKey()
      .$defaultFn(() => newId()),
    document: text("document").notNull(),
    version: integer("version").notNull(),
    status: text("status").$type<"draft" | "published" | "superseded">().notNull(),
    bodyNl: text("body_nl").notNull().default(""),
    bodyFr: text("body_fr").notNull().default(""),
    bodyDe: text("body_de").notNull().default(""),
    bodyEn: text("body_en").notNull().default(""),
    /** What changed and why, for the history (staff only, never shown in the shop). */
    changeNote: text("change_note").notNull().default(""),
    /** Bumped by one on every save of the draft. */
    rev: integer("rev").notNull().default(1),
    createdByType: text("created_by_type").notNull(),
    createdById: text("created_by_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedByType: text("updated_by_type").notNull(),
    updatedById: text("updated_by_id").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    publishedByType: text("published_by_type"),
    publishedById: text("published_by_id"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("legal_document_versions_version_idx").on(t.document, t.version),
    uniqueIndex("legal_document_versions_one_draft_idx")
      .on(t.document)
      .where(sql`${t.status} = 'draft'`),
    uniqueIndex("legal_document_versions_one_published_idx")
      .on(t.document)
      .where(sql`${t.status} = 'published'`),
    check(
      "legal_document_versions_document_check",
      sql`${t.document} IN ('terms', 'privacy', 'cookies')`,
    ),
    check(
      "legal_document_versions_status_check",
      sql`${t.status} IN ('draft', 'published', 'superseded')`,
    ),
    check("legal_document_versions_numbers_check", sql`${t.version} >= 1 AND ${t.rev} >= 1`),
    check(
      "legal_document_versions_published_check",
      sql`(${t.status} = 'draft') = (${t.publishedAt} IS NULL)`,
    ),
    check(
      "legal_document_versions_lengths_check",
      sql`length(${t.bodyNl}) <= 100000 AND length(${t.bodyFr}) <= 100000 AND length(${t.bodyDe}) <= 100000 AND length(${t.bodyEn}) <= 100000 AND length(${t.changeNote}) <= 500`,
    ),
  ],
);
