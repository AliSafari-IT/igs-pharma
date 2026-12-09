import { sql } from "drizzle-orm";
import { boolean, check, integer, pgSchema, text, timestamp } from "drizzle-orm/pg-core";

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
    openingHoursNl: text("opening_hours_nl").notNull(),
    openingHoursFr: text("opening_hours_fr").notNull(),
    openingHoursDe: text("opening_hours_de").notNull(),
    openingHoursEn: text("opening_hours_en").notNull(),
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
      sql`length(${t.name}) BETWEEN 1 AND 100 AND length(${t.legalName}) BETWEEN 1 AND 200 AND length(${t.street}) BETWEEN 1 AND 200 AND length(${t.postalCode}) BETWEEN 1 AND 100 AND length(${t.city}) BETWEEN 1 AND 100 AND length(${t.phone}) BETWEEN 1 AND 100 AND length(${t.email}) BETWEEN 1 AND 254 AND length(${t.pharmacistTitular}) BETWEEN 1 AND 200 AND length(${t.authorisationNumber}) BETWEEN 1 AND 100 AND length(${t.vatNumber}) BETWEEN 1 AND 100 AND length(${t.openingHoursNl}) BETWEEN 1 AND 300 AND length(${t.openingHoursFr}) BETWEEN 1 AND 300 AND length(${t.openingHoursDe}) BETWEEN 1 AND 300 AND length(${t.openingHoursEn}) BETWEEN 1 AND 300`,
    ),
  ],
);
