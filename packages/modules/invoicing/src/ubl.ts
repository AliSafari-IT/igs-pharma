import {
  PEPPOL_SCHEME,
  SELLER_COUNTRY,
  enterpriseNumberOf,
  printable,
  unitPriceExVat,
} from "./domain";
import { PDF_TEXTS, fill } from "./pdf-texts";
import type { InvoiceDocument } from "./views";

/**
 * A company's invoice or credit note as a Peppol BIS Billing 3.0 message (UBL 2.1, EN 16931;
 * igs-pharma#311): THE invoice for the tax law, of which the PDF is a copy. A pure function of the
 * saved document: no network, no database, no clock. `test/ubl.test.ts` checks it against the official
 * rules; the order of the elements is fixed by the UBL schema.
 *
 * The order is paid before it can be invoiced (and refunded before it is credited), so the amount paid
 * is the whole amount and nothing is left to pay.
 */

const NAMESPACES =
  'xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2"';
const CUSTOMIZATION = "urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0";
const PROFILE = "urn:fdc:peppol.eu:2017:poacc:billing:01:1.0";

type Attributes = Readonly<Record<string, string>>;

const ESCAPES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
};
const escapeXml = (value: string): string => value.replace(/[&<>"]/g, (ch) => ESCAPES[ch] ?? "");

/** One element with text; `printable` leaves no character XML does not allow. */
const value = (name: string, text: string, attributes: Attributes = {}): string => {
  const attrs = Object.entries(attributes)
    .map(([key, attribute]) => ` ${key}="${escapeXml(attribute)}"`)
    .join("");
  return `<cbc:${name}${attrs}>${escapeXml(printable(text).trim())}</cbc:${name}>`;
};
const group = (name: string, ...children: readonly string[]): string =>
  `<cac:${name}>${children.join("")}</cac:${name}>`;

/** Cents as euros with two decimals, also below zero: `-1` → `-0.01`. */
export const eurosOf = (cents: number): string => {
  const digits = String(Math.abs(cents)).padStart(3, "0");
  return `${cents < 0 ? "-" : ""}${digits.slice(0, -2)}.${digits.slice(-2)}`;
};
const amount = (name: string, cents: number): string =>
  value(name, eurosOf(cents), { currencyID: "EUR" });

/** `S`: a rate above zero; `Z`: 0 %. */
const taxCategory = (name: string, rateBp: number): string =>
  group(
    name,
    value("ID", rateBp > 0 ? "S" : "Z"),
    value("Percent", String(rateBp / 100)),
    group("TaxScheme", value("ID", "VAT")),
  );

interface Party {
  readonly name: string;
  readonly tradeName: string;
  readonly street: string;
  readonly postalCode: string;
  readonly city: string;
  readonly vatNumber: string;
  readonly contact?: { readonly phone: string; readonly email: string };
}

const party = (p: Party): string => {
  const number = enterpriseNumberOf(p.vatNumber);
  return group(
    "Party",
    value("EndpointID", number, { schemeID: PEPPOL_SCHEME }),
    group("PartyName", value("Name", p.tradeName)),
    group(
      "PostalAddress",
      value("StreetName", p.street),
      value("CityName", p.city),
      value("PostalZone", p.postalCode),
      group("Country", value("IdentificationCode", SELLER_COUNTRY)),
    ),
    group(
      "PartyTaxScheme",
      value("CompanyID", `BE${number}`),
      group("TaxScheme", value("ID", "VAT")),
    ),
    group(
      "PartyLegalEntity",
      value("RegistrationName", p.name),
      value("CompanyID", number, { schemeID: PEPPOL_SCHEME }),
    ),
    ...(p.contact
      ? [
          group(
            "Contact",
            value("Telephone", p.contact.phone),
            value("ElectronicMail", p.contact.email),
          ),
        ]
      : []),
  );
};

export function renderUbl(document: InvoiceDocument): string {
  const { seller, buyer } = document;
  if (!buyer.vatNumber) throw new Error("invoicing.ubl_needs_a_company");
  const t = PDF_TEXTS[document.locale];
  const day = (iso: string) =>
    new Intl.DateTimeFormat(t.intl, { dateStyle: "long", timeZone: "UTC" }).format(
      new Date(`${iso}T00:00:00Z`),
    );
  const credit = document.type === "credit_note";
  const root = credit ? "CreditNote" : "Invoice";
  const net = document.vatTotals.reduce((sum, total) => sum + total.baseCents, 0);

  const lines = document.lines.map((line, index) =>
    group(
      credit ? "CreditNoteLine" : "InvoiceLine",
      value("ID", String(index + 1)),
      // C62: pieces
      value(credit ? "CreditedQuantity" : "InvoicedQuantity", String(line.quantity), {
        unitCode: "C62",
      }),
      amount("LineExtensionAmount", line.lineTotalCents - line.vatCents),
      group(
        "Item",
        value("Name", line.kind === "delivery" ? t.delivery : line.name),
        ...(line.cnk ? [group("SellersItemIdentification", value("ID", line.cnk))] : []),
        taxCategory("ClassifiedTaxCategory", line.vatRateBp),
      ),
      group("Price", value("PriceAmount", unitPriceExVat(line), { currencyID: "EUR" })),
    ),
  );

  return `<?xml version="1.0" encoding="UTF-8"?>
<${root} xmlns="urn:oasis:names:specification:ubl:schema:xsd:${root}-2" ${NAMESPACES}>${[
    value("CustomizationID", CUSTOMIZATION),
    value("ProfileID", PROFILE),
    value("ID", document.reference),
    value("IssueDate", document.issuedOn),
    // 380 is a commercial invoice, 381 a credit note
    credit ? value("CreditNoteTypeCode", "381") : value("InvoiceTypeCode", "380"),
    // one note is allowed: that it is paid, or the sentence the law wants on a credit note
    value("Note", credit ? t.creditVatNote : fill(t.paidNote, { date: day(document.paidOn) })),
    value("DocumentCurrencyCode", "EUR"),
    value("BuyerReference", document.orderReference),
    ...(document.invoice
      ? [
          group(
            "BillingReference",
            group(
              "InvoiceDocumentReference",
              value("ID", document.invoice.reference),
              value("IssueDate", document.invoice.issuedOn),
            ),
          ),
        ]
      : []),
    group(
      "AccountingSupplierParty",
      party({ ...seller, contact: { phone: seller.phone, email: seller.email } }),
    ),
    group(
      "AccountingCustomerParty",
      party({ ...buyer, tradeName: buyer.name, vatNumber: buyer.vatNumber }),
    ),
    group(
      "TaxTotal",
      amount("TaxAmount", document.vatCents),
      ...document.vatTotals.map((total) =>
        group(
          "TaxSubtotal",
          amount("TaxableAmount", total.baseCents),
          amount("TaxAmount", total.vatCents),
          taxCategory("TaxCategory", total.vatRateBp),
        ),
      ),
    ),
    group(
      "LegalMonetaryTotal",
      amount("LineExtensionAmount", net),
      amount("TaxExclusiveAmount", net),
      amount("TaxInclusiveAmount", net + document.vatCents),
      amount("PrepaidAmount", document.totalCents),
      ...(document.roundingCents !== 0
        ? [amount("PayableRoundingAmount", document.roundingCents)]
        : []),
      amount("PayableAmount", 0),
    ),
    ...lines,
  ].join("")}</${root}>
`;
}
