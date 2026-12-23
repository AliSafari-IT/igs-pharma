/**
 * The storefront's invoice form (igs-pharma#309): its fields and what the module's answers mean here.
 * Browser-safe: the form imports it, so it names the module's fields and countries (`BUYER_FIELDS`,
 * `BUYER_COUNTRIES`) instead of importing server code. Change both together; the module still decides.
 */
export const INVOICE_FIELDS = ["name", "street", "postalCode", "city", "country"] as const;
export type InvoiceField = (typeof INVOICE_FIELDS)[number];

export const INVOICE_COUNTRIES = ["BE", "NL", "LU", "FR", "DE"] as const;

export type InvoiceValues = Readonly<Record<InvoiceField, string>>;

/** Why no invoice was made: a message key of the `invoice` namespace. */
export type InvoiceFailure = "failureNotPossible" | "failureNotReady" | "failureGeneric";

export interface InvoiceState {
  readonly values: InvoiceValues;
  /** Per field, a message key of the `invoice` namespace. */
  readonly errors: Partial<Record<InvoiceField, string>>;
  readonly failure: InvoiceFailure | null;
}

/** The message under a field, from the issue code the module answers with. */
const errorKey = (field: InvoiceField, code: string): string =>
  field === "postalCode"
    ? "postalCodeInvalid"
    : field === "country"
      ? "countryInvalid"
      : code === "required"
        ? `${field}Required`
        : code === "too_long"
          ? "tooLong"
          : "invalid";

/** The module's `buyer.<field>` issues as message keys per field. */
export function invoiceErrors(
  issues: readonly { readonly path: string; readonly code: string }[] | undefined,
): Partial<Record<InvoiceField, string>> {
  const errors: Partial<Record<InvoiceField, string>> = {};
  for (const field of INVOICE_FIELDS) {
    const issue = issues?.find((item) => item.path === `buyer.${field}`);
    if (issue) errors[field] = errorKey(field, issue.code);
  }
  return errors;
}

export const invoiceFailureOf = (code: string): InvoiceFailure =>
  code.startsWith("invoicing.order_")
    ? "failureNotPossible"
    : code === "invoicing.seller_not_ready"
      ? "failureNotReady"
      : "failureGeneric";
