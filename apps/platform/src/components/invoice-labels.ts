import type { BuyerField, DocumentType, TransmissionStatus } from "@igs/module-invoicing";

/** Texts of the invoice screens (igs-pharma#309, companies over Peppol #311). */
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
  vatNumber: "Company number",
};

/** How far a company's document got over Peppol. */
export const TRANSMISSION_LABELS: Readonly<Record<TransmissionStatus, string>> = {
  waiting: "Waiting to be sent",
  sent: "Sent",
  delivered: "Delivered",
  failed: "Refused",
  not_reachable: "Not on Peppol",
};
export const TRANSMISSION_BADGE = {
  waiting: "neutral",
  sent: "primary",
  delivered: "success",
  failed: "error",
  not_reachable: "error",
} as const satisfies Readonly<Record<TransmissionStatus, string>>;

/** Why a document is not delivered yet, in a sentence; `null` when there is nothing to add. */
export function transmissionNote(transmission: {
  readonly status: TransmissionStatus;
  readonly errorCode: string | null;
}): string | null {
  const { status, errorCode } = transmission;
  if (status === "not_reachable") {
    return "This company can't receive invoices through Peppol. Send it the PDF, and try again once it is registered.";
  }
  if (status === "failed") {
    return `The Peppol provider refused it${errorCode ? ` (${errorCode})` : ""}. Send it again once that is solved.`;
  }
  return errorCode === "unavailable"
    ? "The Peppol provider gives no answer. It is tried again by itself."
    : null;
}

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
  "invoicing.companies_switched_off": "Invoices for companies are switched off.",
  "invoicing.transmission_not_stopped":
    "This document is already on its way, or was delivered. Reload the page.",
  "invoicing.document_not_found": "This document doesn't exist.",
  "orders.order_not_found": "This order doesn't exist.",
  "kernel.forbidden": "You don't have access to this.",
  "kernel.mfa_required": "Confirm your sign-in with your second step first.",
  "kernel.validation_failed": "Check what you entered.",
};

export const invoiceErrorMessage = (code: string | undefined): string =>
  (code && Object.hasOwn(ERRORS, code) && ERRORS[code]) || "That didn't work. Try again.";

/** What is wrong with one field, from the code the module answers with. */
export const buyerIssueMessage = (code: string, field?: BuyerField): string =>
  code === "required"
    ? "Fill this in."
    : field === "vatNumber"
      ? "This is not a valid Belgian company number (10 digits)."
      : field === "country"
        ? "Only Belgian companies can get an invoice here."
        : code === "too_long"
          ? "This is too long."
          : "This can't be printed on an invoice. Check it.";

/** A day (`2026-12-23`) as staff read it, e.g. "23 Dec 2026". */
export const formatDay = (day: string): string =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" }).format(
    new Date(`${day}T00:00:00Z`),
  );
