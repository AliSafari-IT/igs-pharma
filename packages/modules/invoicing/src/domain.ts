import { normalizeBelgianVat } from "@igs/config";

import { PRINTABLE_RANGES } from "./pdf-fonts";

/** Rules of the invoicing module (igs-pharma#309, companies #311), free of I/O. */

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

/** Who an invoice is for: a private person, or a Belgian company, whose invoice goes over Peppol. */
export const BUYER_KINDS = ["private", "company"] as const;
export type BuyerKind = (typeof BUYER_KINDS)[number];

/** Who the invoice is made out to; `name` is the company's name when there is a `vatNumber`. */
export interface Buyer {
  readonly name: string;
  readonly street: string;
  readonly postalCode: string;
  readonly city: string;
  readonly country: BuyerCountry;
  /** `BE 0123.456.789` for a company, `null` for a private person. */
  readonly vatNumber: string | null;
}

export const BUYER_FIELDS = [
  "name",
  "street",
  "postalCode",
  "city",
  "country",
  "vatNumber",
] as const;
export type BuyerField = (typeof BUYER_FIELDS)[number];
export type BuyerIssueCode = "required" | "too_long" | "invalid";

const clean = (value: string): string => value.normalize("NFC").trim().replace(/ +/g, " ");

/**
 * Checks and tidies a buyer; the issues name the field and never repeat its value. A company is a
 * Belgian one: its number is checked (the last two digits are a checksum). A number given for a
 * private person is ignored.
 */
export function parseBuyer(
  input: Readonly<Record<BuyerField, string>> & { readonly kind: BuyerKind },
):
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
  const company = input.kind === "company";
  if (!country || (company && country !== SELLER_COUNTRY)) {
    issues.push({ field: "country", code: "invalid" });
  }
  const postalCode = clean(input.postalCode).toUpperCase();
  if (!postalCode) issues.push({ field: "postalCode", code: "required" });
  else if (!POSTAL_CODE[country ?? "BE"].test(postalCode)) {
    issues.push({ field: "postalCode", code: "invalid" });
  }
  const vatNumber = company ? normalizeBelgianVat(input.vatNumber) : null;
  if (company && !vatNumber) {
    issues.push({ field: "vatNumber", code: clean(input.vatNumber) ? "invalid" : "required" });
  }
  if (issues.length > 0 || !country) return { ok: false, issues };
  return { ok: true, buyer: { name, street, postalCode, city, country, vatNumber } };
}

/** The ten digits of a Belgian company number: `BE 0123.456.789` → `0123456789`. */
export const enterpriseNumberOf = (vatNumber: string): string => vatNumber.replace(/\D/g, "");

/** The Peppol scheme of the Belgian company number (rule PEPPOL-COMMON-R043: ten digits, no `BE`). */
export const PEPPOL_SCHEME = "0208";

/** A Belgian company's address on Peppol, `0208:0123456789`. */
export const peppolIdOf = (vatNumber: string): string =>
  `${PEPPOL_SCHEME}:${enterpriseNumberOf(vatNumber)}`;

/**
 * Where a company's document is on its way over Peppol (igs-pharma#311): `waiting` to be sent, `sent`
 * to the Access Point, `delivered` to the company's; or stopped until staff send it again, because the
 * provider refused it (`failed`) or the company can't be found on Peppol (`not_reachable`).
 */
export const TRANSMISSION_STATUSES = [
  "waiting",
  "sent",
  "delivered",
  "failed",
  "not_reachable",
] as const;
export type TransmissionStatus = (typeof TRANSMISSION_STATUSES)[number];

/** The statuses staff may send again from. */
export const RETRYABLE_STATUSES = [
  "failed",
  "not_reachable",
] as const satisfies readonly TransmissionStatus[];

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
 * The VAT per rate of a private person's invoice, lowest rate first: the sum of the lines, never
 * recomputed on the total, so the rates always add up to the VAT the order was paid with.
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

export interface CompanyTotals {
  readonly vatTotals: readonly VatTotal[];
  readonly vatCents: number;
  /** What is left between the amounts with VAT and what was paid; a cent or a few, either way. */
  readonly roundingCents: number;
}

/**
 * The amounts of a company's invoice (igs-pharma#311). An e-invoice counts the VAT once per rate, on
 * the sum of the lines without VAT, rounded half up to a cent; the shop's prices include VAT, so the
 * result can differ by a cent from what was paid. That difference is the document's rounding: the
 * customer owes exactly what they paid.
 */
export function companyTotalsOf(lines: readonly AmountLine[]): CompanyTotals {
  const vatTotals = vatTotalsOf(lines).map((total) => ({
    ...total,
    vatCents: Math.floor((2 * total.baseCents * total.vatRateBp + 10_000) / 20_000),
  }));
  const vatCents = vatTotals.reduce((sum, total) => sum + total.vatCents, 0);
  const paid = lines.reduce((sum, line) => sum + line.lineTotalCents, 0);
  const base = vatTotals.reduce((sum, total) => sum + total.baseCents, 0);
  return { vatTotals, vatCents, roundingCents: paid - base - vatCents };
}

/** A unit price without VAT, in euros with up to four decimals: what a quantity of it cost, divided. */
export const unitPriceExVat = (line: AmountLine & { readonly quantity: number }): string => {
  const [whole, decimals = ""] = ((line.lineTotalCents - line.vatCents) / line.quantity / 100)
    .toFixed(4)
    .split(".");
  return `${whole}.${decimals.replace(/0{1,2}$/, "")}`;
};
