/**
 * The storefront's invoice form (igs-pharma#309, companies #311): its fields and what the module's answers mean here.
 * Browser-safe: the form imports it, so it names the module's fields and countries (`BUYER_FIELDS`,
 * `BUYER_COUNTRIES`) instead of importing server code. Change both together; the module still decides.
 */
export const INVOICE_FIELDS = [
  "name",
  "street",
  "postalCode",
  "city",
  "country",
  "vatNumber",
] as const;
export type InvoiceField = (typeof INVOICE_FIELDS)[number];

export const INVOICE_COUNTRIES = ["BE", "NL", "LU", "FR", "DE"] as const;

export const INVOICE_KINDS = ["private", "company"] as const;
export type InvoiceKind = (typeof INVOICE_KINDS)[number];

export type InvoiceValues = Readonly<Record<InvoiceField, string>> & {
  readonly kind: InvoiceKind;
};

/** Why no invoice was made: a message key of the `invoice` namespace. */
export type InvoiceFailure = "failureNotPossible" | "failureNotReady" | "failureGeneric";

export interface InvoiceState {
  readonly values: InvoiceValues;
  /** Per field, a message key of the `invoice` namespace. */
  readonly errors: Partial<Record<InvoiceField, string>>;
  readonly failure: InvoiceFailure | null;
}

/** The message under a field, from the issue code the module answers with. */
function errorKey(field: InvoiceField, code: string, kind: InvoiceKind): string {
  if (field === "postalCode") return "postalCodeInvalid";
  if (field === "country") return kind === "company" ? "countryCompany" : "countryInvalid";
  if (field === "vatNumber") return "vatNumberInvalid";
  if (field === "name" && code === "required" && kind === "company") return "companyNameRequired";
  if (code === "required") return `${field}Required`;
  return code === "too_long" ? "tooLong" : "invalid";
}

/** The module's `buyer.<field>` issues as message keys per field. */
export function invoiceErrors(
  issues: readonly { readonly path: string; readonly code: string }[] | undefined,
  kind: InvoiceKind,
): Partial<Record<InvoiceField, string>> {
  const errors: Partial<Record<InvoiceField, string>> = {};
  for (const field of INVOICE_FIELDS) {
    const issue = issues?.find((item) => item.path === `buyer.${field}`);
    if (issue) errors[field] = errorKey(field, issue.code, kind);
  }
  return errors;
}

export const invoiceFailureOf = (code: string): InvoiceFailure =>
  code.startsWith("invoicing.order_")
    ? "failureNotPossible"
    : code === "invoicing.seller_not_ready"
      ? "failureNotReady"
      : "failureGeneric";
