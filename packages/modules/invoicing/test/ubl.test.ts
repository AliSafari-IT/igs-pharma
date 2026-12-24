// The e-invoice of a company (igs-pharma#311) against the official Peppol rules. Needs the internet: see
// ./peppol-rules.ts.
import { beforeAll, describe, expect, it } from "vitest";

import { type InvoiceDocument, renderUbl } from "../src";
import { INVOICE_LOCALES, companyTotalsOf } from "../src/domain";
import { eurosOf } from "../src/ubl";
import { loadPeppolRules } from "./peppol-rules";

type Line = InvoiceDocument["lines"][number];

/** A line as the order counts it: the VAT part of its total, rounded to a cent. */
const line = (
  unitPriceCents: number,
  quantity: number,
  vatRateBp: number,
  patch: Partial<Line> = {},
): Line => {
  const lineTotalCents = unitPriceCents * quantity;
  return {
    kind: "product",
    name: "Demo product",
    cnk: "1000001",
    quantity,
    vatRateBp,
    unitPriceCents,
    lineTotalCents,
    vatCents: Math.round((lineTotalCents * vatRateBp) / (10_000 + vatRateBp)),
    ...patch,
  };
};
const delivery = line(495, 1, 2_100, { kind: "delivery", name: "delivery", cnk: null });

const document = (
  lines: readonly Line[],
  patch: Partial<InvoiceDocument> = {},
): InvoiceDocument => {
  const { vatTotals, vatCents, roundingCents } = companyTotalsOf(lines);
  return {
    documentId: "0199b2c0-0000-7000-8000-000000000001",
    type: "invoice",
    reference: "INV-2026-000012",
    issuedOn: "2026-12-23",
    paidOn: "2026-12-21",
    totalCents: lines.reduce((sum, { lineTotalCents }) => sum + lineTotalCents, 0),
    vatCents,
    roundingCents,
    orderId: "0199b2c0-0000-7000-8000-000000000002",
    orderReference: "IGS-2026-000123",
    invoice: null,
    locale: "nl",
    seller: {
      name: "Demo Pharma BV",
      tradeName: "Demo Apotheek",
      street: "Kerkstraat 1",
      postalCode: "2000",
      city: "Antwerpen",
      country: "BE",
      vatNumber: "BE 0739.742.487",
      email: "info@example.be",
      phone: "+32 3 000 00 00",
    },
    buyer: {
      name: "Demo & Zoon <NV>",
      street: 'Demostraat 12 "bus 3"',
      postalCode: "1000",
      city: "Brussel",
      country: "BE",
      vatNumber: "BE 0123.456.749",
    },
    lines,
    vatTotals,
    ...patch,
  };
};
const rounding = [line(100, 1, 600), line(100, 1, 600, { cnk: "1000002" })];

let broken: (ubl: string) => string[];
beforeAll(async () => {
  broken = await loadPeppolRules();
}, 90_000);

describe("the official Peppol rules", () => {
  it.each<[string, InvoiceDocument]>([
    ["one rate", document([line(745, 2, 600)])],
    ["two rates", document([line(745, 2, 600), line(1_299, 1, 2_100)])],
    ["a delivery fee", document([line(745, 1, 600), delivery])],
    ["a cent of rounding", document(rounding)],
    ["a price that does not divide", document([line(333, 100, 2_100), line(1, 99, 600)])],
    ["0 %", document([line(500, 1, 0), line(745, 1, 600)])],
    [
      "a credit note",
      document(rounding, {
        type: "credit_note",
        reference: "CRN-2026-000001",
        invoice: { reference: "INV-2026-000012", issuedOn: "2026-12-23" },
      }),
    ],
    ...INVOICE_LOCALES.map((locale): [string, InvoiceDocument] => [
      `language ${locale}`,
      document([delivery], { locale }),
    ]),
  ])("%s", (_, example) => {
    expect(broken(renderUbl(example))).toEqual([]);
  });

  it("do catch a mistake", () => {
    const ubl = renderUbl(document([line(745, 2, 600)]));
    const rules = (from: string, to: string) => {
      expect(ubl).toContain(from);
      return broken(ubl.replaceAll(from, to)).map((found) => found.split(":")[0]);
    };
    expect(rules("0123456749", "0123456748")).toContain("PEPPOL-COMMON-R043");
    expect(rules(">7.03<", ">7.13<")).toContain("PEPPOL-EN16931-R120");
    expect(rules(">0.00<", ">1.00<")).toContain("BR-CO-16");
  });
});

describe("the message", () => {
  it("says what was paid, with the cent of rounding, and that nothing is left to pay", () => {
    const ubl = renderUbl(document(rounding));
    const total = ubl.match(/<cac:LegalMonetaryTotal>.*<\/cac:LegalMonetaryTotal>/)?.[0] ?? "";
    expect(
      [...total.matchAll(/<cbc:(\w+) currencyID="EUR">([^<]*)</g)].map((m) => [m[1], m[2]]),
    ).toEqual([
      ["LineExtensionAmount", "1.88"],
      ["TaxExclusiveAmount", "1.88"],
      ["TaxInclusiveAmount", "1.99"],
      ["PrepaidAmount", "2.00"],
      ["PayableRoundingAmount", "0.01"],
      ["PayableAmount", "0.00"],
    ]);
    // one cent of rounding down is written as a negative amount
    expect([eurosOf(-1), eurosOf(-123), eurosOf(5), eurosOf(12_345)]).toEqual([
      "-0.01",
      "-1.23",
      "0.05",
      "123.45",
    ]);
  });

  it("escapes what people typed", () => {
    const ubl = renderUbl(document([line(745, 1, 600, { name: "Zalf <5%> & co\u0007" })]));
    expect(ubl).toContain("Demo &amp; Zoon &lt;NV&gt;");
    expect(ubl).toContain("Zalf &lt;5%&gt; &amp; co?");
  });

  it("is never made for a private person", () => {
    const { buyer } = document(rounding);
    expect(() => renderUbl(document(rounding, { buyer: { ...buyer, vatNumber: null } }))).toThrow(
      "invoicing.ubl_needs_a_company",
    );
  });
});
