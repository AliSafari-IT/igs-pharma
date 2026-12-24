import { newId } from "@igs/db/ids";
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  check,
  date,
  index,
  integer,
  pgSchema,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { DOCUMENT_TYPES, INVOICE_LOCALES, LINE_KINDS, TRANSMISSION_STATUSES } from "./domain";

/**
 * Invoices and credit notes (igs-pharma#309). Every document is a full SNAPSHOT: the seller, the
 * buyer, the lines, the VAT and the amounts are copied in, so a later change to an order, a product or
 * the pharmacy's details never changes a document. Triggers (migration `0139`) refuse any change or
 * delete, check that the amounts add up at commit, and keep the numbers without a gap. `order_id` and
 * `refund_id` are ids of the orders module's rows, without a foreign key (module-anatomy rule 2).
 */
export const invoicing = pgSchema("invoicing");

const oneOf = (column: string, values: readonly string[]) =>
  sql.raw(`${column} IN (${values.map((v) => `'${v}'`).join(", ")})`);

/** The last number handed out per type and calendar year (Brussels). Only ever goes up by one. */
export const counters = invoicing.table(
  "counters",
  {
    type: text("type").notNull(),
    year: integer("year").notNull(),
    lastNumber: integer("last_number").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.type, t.year] }),
    check("counters_type_check", oneOf("type", DOCUMENT_TYPES)),
    check("counters_year_check", sql`${t.year} BETWEEN 2026 AND 2199`),
    check("counters_last_number_check", sql`${t.lastNumber} > 0`),
  ],
);

export const documents = invoicing.table(
  "documents",
  {
    id: uuid("id")
      .primaryKey()
      .$defaultFn(() => newId()),
    type: text("type").notNull(),
    year: integer("year").notNull(),
    number: integer("number").notNull(),
    /** `INV-2026-000001` or `CRN-2026-000001`. */
    reference: text("reference").notNull(),
    orderId: uuid("order_id").notNull(),
    /** The order's number, as the customer knows it. */
    orderReference: text("order_reference").notNull(),
    /** A credit note's invoice; NULL for an invoice. */
    invoiceId: uuid("invoice_id").references((): AnyPgColumn => documents.id, {
      onDelete: "restrict",
    }),
    /** The refund a credit note is for; NULL for an invoice. */
    refundId: uuid("refund_id"),
    locale: text("locale").notNull(),
    /** The date on the document (Brussels). */
    issuedOn: date("issued_on", { mode: "string" }).notNull(),
    /** The day the order was paid (Brussels). */
    paidOn: date("paid_on", { mode: "string" }).notNull(),
    currency: text("currency").notNull().default("EUR"),
    /** VAT included. A credit note's amounts are positive too: its type says they go back. */
    totalCents: integer("total_cents").notNull(),
    vatCents: integer("vat_cents").notNull(),
    /** A company's invoice counts its VAT per rate: what that leaves of the amount paid (#311). */
    roundingCents: integer("rounding_cents").notNull().default(0),
    lineCount: smallint("line_count").notNull(),
    sellerName: text("seller_name").notNull(),
    sellerTradeName: text("seller_trade_name").notNull(),
    sellerStreet: text("seller_street").notNull(),
    sellerPostalCode: text("seller_postal_code").notNull(),
    sellerCity: text("seller_city").notNull(),
    sellerCountry: text("seller_country").notNull(),
    sellerVatNumber: text("seller_vat_number").notNull(),
    sellerEmail: text("seller_email").notNull(),
    sellerPhone: text("seller_phone").notNull(),
    buyerName: text("buyer_name").notNull(),
    buyerStreet: text("buyer_street").notNull(),
    buyerPostalCode: text("buyer_postal_code").notNull(),
    buyerCity: text("buyer_city").notNull(),
    buyerCountry: text("buyer_country").notNull(),
    /** `BE 0123.456.789` of a company, whose document goes over Peppol; NULL for a private person. */
    buyerVatNumber: text("buyer_vat_number"),
    issuedByType: text("issued_by_type").notNull(),
    issuedById: text("issued_by_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check("documents_type_check", oneOf("type", DOCUMENT_TYPES)),
    check("documents_locale_check", oneOf("locale", INVOICE_LOCALES)),
    check("documents_currency_check", sql`${t.currency} = 'EUR'`),
    check("documents_number_check", sql`${t.number} > 0`),
    check(
      "documents_reference_check",
      sql`${t.reference} = (CASE ${t.type} WHEN 'invoice' THEN 'INV' ELSE 'CRN' END) || '-' || ${t.year} || '-' || lpad(${t.number}::text, greatest(6, length(${t.number}::text)), '0')`,
    ),
    check(
      "documents_amounts_check",
      sql`${t.totalCents} > 0 AND ${t.vatCents} >= 0 AND ${t.vatCents} <= ${t.totalCents}`,
    ),
    check(
      "documents_company_check",
      sql`CASE WHEN ${t.buyerVatNumber} IS NULL THEN ${t.roundingCents} = 0
        ELSE ${t.buyerCountry} = 'BE' AND ${t.buyerVatNumber} ~ '^BE [01][0-9]{3}[.][0-9]{3}[.][0-9]{3}$' END`,
    ),
    check("documents_line_count_check", sql`${t.lineCount} > 0`),
    // a credit note names its invoice and its refund; an invoice names neither
    check(
      "documents_credit_check",
      sql`(${t.type} = 'credit_note') = (${t.invoiceId} IS NOT NULL) AND (${t.type} = 'credit_note') = (${t.refundId} IS NOT NULL)`,
    ),
    uniqueIndex("documents_series_idx").on(t.type, t.year, t.number),
    uniqueIndex("documents_reference_idx").on(t.reference),
    uniqueIndex("documents_one_invoice_per_order_idx")
      .on(t.orderId)
      .where(sql`${t.type} = 'invoice'`),
    uniqueIndex("documents_one_credit_note_per_invoice_idx").on(t.invoiceId),
    index("documents_order_idx").on(t.orderId),
    index("documents_created_idx").on(t.createdAt, t.id),
  ],
);

export const documentLines = invoicing.table(
  "document_lines",
  {
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "restrict" }),
    position: smallint("position").notNull(),
    kind: text("kind").notNull(),
    /** The product's name when the order was placed; empty for the delivery line (the PDF names it). */
    name: text("name").notNull(),
    cnk: text("cnk"),
    quantity: integer("quantity").notNull(),
    vatRateBp: integer("vat_rate_bp").notNull(),
    /** VAT included, like the shop's prices. */
    unitPriceCents: integer("unit_price_cents").notNull(),
    lineTotalCents: integer("line_total_cents").notNull(),
    vatCents: integer("vat_cents").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.documentId, t.position] }),
    check("document_lines_kind_check", oneOf("kind", LINE_KINDS)),
    check(
      "document_lines_name_check",
      sql`(${t.kind} = 'product') = (${t.name} <> '') AND (${t.kind} = 'product') = (${t.cnk} IS NOT NULL)`,
    ),
    check("document_lines_rate_check", sql`${t.vatRateBp} BETWEEN 0 AND 10000`),
    check(
      "document_lines_amounts_check",
      sql`${t.quantity} > 0 AND ${t.unitPriceCents} >= 0
        AND ${t.lineTotalCents} = ${t.quantity} * ${t.unitPriceCents}
        AND ${t.vatCents} >= 0 AND ${t.vatCents} <= ${t.lineTotalCents}`,
    ),
  ],
);

export const vatTotals = invoicing.table(
  "vat_totals",
  {
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "restrict" }),
    vatRateBp: integer("vat_rate_bp").notNull(),
    /** Without VAT. */
    baseCents: integer("base_cents").notNull(),
    vatCents: integer("vat_cents").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.documentId, t.vatRateBp] }),
    check("vat_totals_amounts_check", sql`${t.baseCents} >= 0 AND ${t.vatCents} >= 0`),
  ],
);

/**
 * A company's document on its way over Peppol (igs-pharma#311): the exact XML that is sent, made with
 * the document and kept as long, and how far it got. Only the progress ever changes (triggers in
 * migration `0143`).
 */
export const transmissions = invoicing.table(
  "transmissions",
  {
    documentId: uuid("document_id")
      .primaryKey()
      .references(() => documents.id, { onDelete: "restrict" }),
    /** The company's address on Peppol, `0208:0123456789`. */
    receiver: text("receiver").notNull(),
    ubl: text("ubl").notNull(),
    status: text("status").notNull().default("waiting"),
    /** Goes up each time staff send it again: a new round is a new message for the provider. */
    round: smallint("round").notNull().default(1),
    /** How often the provider could not be reached in this round. */
    attempts: integer("attempts").notNull().default(0),
    /** The provider's id of the message, once sent. */
    providerId: text("provider_id"),
    /** Why it stopped or could not be sent yet: a short code, never the provider's text. */
    errorCode: text("error_code"),
    /** When this round started. */
    requestedAt: timestamp("requested_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    check("transmissions_status_check", oneOf("status", TRANSMISSION_STATUSES)),
    check("transmissions_receiver_check", sql`${t.receiver} ~ '^0208:[01][0-9]{9}$'`),
    check("transmissions_counts_check", sql`${t.round} > 0 AND ${t.attempts} >= 0`),
    check(
      "transmissions_provider_id_check",
      sql`${t.status} NOT IN ('sent', 'delivered') OR ${t.providerId} IS NOT NULL`,
    ),
    check("transmissions_error_code_check", sql`${t.errorCode} ~ '^[a-z0-9_]{1,60}$'`),
    index("transmissions_status_idx").on(t.status, t.updatedAt),
  ],
);
