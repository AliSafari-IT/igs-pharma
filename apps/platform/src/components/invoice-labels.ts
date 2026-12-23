import type { BuyerField, DocumentType } from "@igs/module-invoicing";

/** Texts of the invoice screens (igs-pharma#309). */
export const DOCUMENT_TYPE_LABELS: Readonly<Record<DocumentType, string>> = {
  invoice: "Invoice",
  credit_note: "Credit note",
};

/** The countries a buyer can live in, as `BUYER_COUNTRIES` of the module. */
export const COUNTRY_LABELS: Readonly<Record<string, string>> = {
  BE: "Belgium",
  NL: "Netherlands",
  LU: "Luxembourg",
  FR: "France",
  DE: "Germany",
};

export const BUYER_FIELD_LABELS: Readonly<Record<BuyerField, string>> = {
  name: "Name",
  street: "Street and number",
  postalCode: "Postal code",
  city: "City",
  country: "Country",
};

const ERRORS: Readonly<Record<string, string>> = {
  "invoicing.order_not_paid": "This order is not paid, so it can't have an invoice.",
  "invoicing.order_test_order":
    "This is a test order from the shop preview: no money moved, so it can't have an invoice.",
  "invoicing.order_refunded":
    "This order's money went back (or is on its way back), so it can't have an invoice.",
  "invoicing.seller_not_ready":
    "The pharmacy's legal name, address or VAT number is not filled in yet. The owner adds them under Settings, Pharmacy details.",
  "invoicing.switched_off": "Invoices are switched off.",
  "invoicing.buyer_invalid": "Check the customer's details below.",
  "invoicing.document_not_found": "This document doesn't exist.",
  "orders.order_not_found": "This order doesn't exist.",
  "kernel.forbidden": "You don't have access to this.",
  "kernel.mfa_required": "Confirm your sign-in with your second step first.",
  "kernel.validation_failed": "Check what you entered.",
};

export const invoiceErrorMessage = (code: string | undefined): string =>
  (code && Object.hasOwn(ERRORS, code) && ERRORS[code]) || "That didn't work. Try again.";

/** What is wrong with one field, from the code the module answers with. */
export const buyerIssueMessage = (code: string): string =>
  code === "required"
    ? "Fill this in."
    : code === "too_long"
      ? "This is too long."
      : "This can't be printed on an invoice. Check it.";

/** A day (`2026-12-23`) as staff read it, e.g. "23 Dec 2026". */
export const formatDay = (day: string): string =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" }).format(
    new Date(`${day}T00:00:00Z`),
  );
