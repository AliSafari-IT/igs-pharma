import { PRINTABLE_RANGES } from "./pdf-fonts";

/** Rules of the invoicing module (igs-pharma#309), free of I/O. */

export const DOCUMENT_TYPES = ["invoice", "credit_note"] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const INVOICE_LOCALES = ["nl", "fr", "de", "en"] as const;
export type InvoiceLocale = (typeof INVOICE_LOCALES)[number];

/** Each type has its own series per calendar year (Brussels): `INV-2026-000001`, `CRN-2026-000001`. */
export const DOCUMENT_PREFIX: Readonly<Record<DocumentType, string>> = {
  invoice: "INV",
  credit_note: "CRN",
};

export const DOCUMENT_REFERENCE_PATTERN = /^(INV|CRN)-[0-9]{4}-[0-9]{6,}$/;

export const formatDocumentReference = (type: DocumentType, year: number, number: number): string =>
  `${DOCUMENT_PREFIX[type]}-${year}-${String(number).padStart(6, "0")}`;

export const LINE_KINDS = ["product", "delivery"] as const;
export type LineKind = (typeof LINE_KINDS)[number];

/** The country the pharmacy is in, and where a consumer who asks for an invoice may live. */
export const SELLER_COUNTRY = "BE";
export const BUYER_COUNTRIES = ["BE", "NL", "LU", "FR", "DE"] as const;
export type BuyerCountry = (typeof BUYER_COUNTRIES)[number];

export const BUYER_NAME_MAX = 120;
export const BUYER_STREET_MAX = 128;
export const BUYER_CITY_MAX = 80;

const POSTAL_CODE: Readonly<Record<BuyerCountry, RegExp>> = {
  BE: /^[1-9][0-9]{3}$/,
  NL: /^[1-9][0-9]{3} ?[A-Za-z]{2}$/,
  LU: /^(L-)?[0-9]{4}$/i,
  FR: /^[0-9]{5}$/,
  DE: /^[0-9]{5}$/,
};

/**
 * Whether the PDF's font has every character: a name it cannot print would make a wrong legal
 * document, so it is refused when the invoice is asked for, not discovered on paper.
 */
export function isPrintable(text: string): boolean {
  return [...text].every((ch) => {
    const code = ch.codePointAt(0) ?? 0;
    return PRINTABLE_RANGES.some(([from, to]) => code >= from && code <= to);
  });
}

/** The text with every character the font lacks replaced by "?" (a product name is never refused). */
export const printable = (text: string): string =>
  [...text.normalize("NFC")].map((ch) => (isPrintable(ch) ? ch : "?")).join("");

/** Who the invoice is made out to: a consumer (no company, no VAT number: those need Peppol). */
export interface Buyer {
  readonly name: string;
  readonly street: string;
  readonly postalCode: string;
  readonly city: string;
  readonly country: BuyerCountry;
}

export const BUYER_FIELDS = ["name", "street", "postalCode", "city", "country"] as const;
export type BuyerField = (typeof BUYER_FIELDS)[number];
export type BuyerIssueCode = "required" | "too_long" | "invalid";

const clean = (value: string): string => value.normalize("NFC").trim().replace(/ +/g, " ");

/** Checks and tidies a buyer; the issues name the field and never repeat its value. */
export function parseBuyer(input: Readonly<Record<BuyerField, string>>):
  | { readonly ok: true; readonly buyer: Buyer }
  | {
      readonly ok: false;
      readonly issues: readonly { readonly field: BuyerField; readonly code: BuyerIssueCode }[];
    } {
  const issues: { field: BuyerField; code: BuyerIssueCode }[] = [];
  const text = (field: BuyerField, max: number) => {
    const value = clean(input[field]);
    if (!value) issues.push({ field, code: "required" });
    else if (value.length > max) issues.push({ field, code: "too_long" });
    else if (!isPrintable(value)) issues.push({ field, code: "invalid" });
    return value;
  };
  const name = text("name", BUYER_NAME_MAX);
  const street = text("street", BUYER_STREET_MAX);
  const city = text("city", BUYER_CITY_MAX);
  const country = BUYER_COUNTRIES.find((code) => code === input.country);
  if (!country) issues.push({ field: "country", code: "invalid" });
  const postalCode = clean(input.postalCode).toUpperCase();
  if (!postalCode) issues.push({ field: "postalCode", code: "required" });
  else if (!POSTAL_CODE[country ?? "BE"].test(postalCode)) {
    issues.push({ field: "postalCode", code: "invalid" });
  }
  if (issues.length > 0 || !country) return { ok: false, issues };
  return { ok: true, buyer: { name, street, postalCode, city, country } };
}

export interface AmountLine {
  readonly vatRateBp: number;
  /** VAT included. */
  readonly lineTotalCents: number;
  readonly vatCents: number;
}

export interface VatTotal {
  readonly vatRateBp: number;
  /** Without VAT. */
  readonly baseCents: number;
  readonly vatCents: number;
}

/**
 * The VAT per rate, lowest rate first: the sum of the lines, never recomputed on the total, so the
 * rates always add up to the VAT the order was paid with.
 */
export function vatTotalsOf(lines: readonly AmountLine[]): VatTotal[] {
  const totals = new Map<number, { baseCents: number; vatCents: number }>();
  for (const line of lines) {
    const total = totals.get(line.vatRateBp) ?? { baseCents: 0, vatCents: 0 };
    total.baseCents += line.lineTotalCents - line.vatCents;
    total.vatCents += line.vatCents;
    totals.set(line.vatRateBp, total);
  }
  return [...totals]
    .sort(([a], [b]) => a - b)
    .map(([vatRateBp, total]) => ({ vatRateBp, ...total }));
}
