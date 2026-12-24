// The PDF (igs-pharma#309): drawn from the saved document alone, in its language.
import { describe, expect, it } from "vitest";

import { type InvoiceDocument, renderDocumentPdf } from "../src";
import { INVOICE_LOCALES } from "../src/domain";
import { PDF_TEXTS } from "../src/pdf-texts";

const line = (index: number): InvoiceDocument["lines"][number] => ({
  kind: "product",
  name: `Product met een vrij lange naam voor op papier ${index} α`,
  cnk: String(1_000_000 + index),
  quantity: 2,
  vatRateBp: 600,
  unitPriceCents: 745,
  lineTotalCents: 1_490,
  vatCents: 84,
});

const document = (patch: Partial<InvoiceDocument> = {}): InvoiceDocument => ({
  documentId: "0199b2c0-0000-7000-8000-000000000001",
  type: "invoice",
  reference: "INV-2026-000012",
  issuedOn: "2026-12-23",
  paidOn: "2026-12-21",
  totalCents: 1_490,
  vatCents: 84,
  roundingCents: 0,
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
    name: "Šárka Łukasz",
    street: "Demostraat 12",
    postalCode: "1000",
    city: "Brussel",
    country: "BE",
    vatNumber: null,
  },
  lines: [line(1)],
  vatTotals: [{ vatRateBp: 600, baseCents: 1_406, vatCents: 84 }],
  ...patch,
});

const pagesOf = (pdf: Uint8Array) =>
  (
    Buffer.from(pdf)
      .toString("latin1")
      .match(/\/Type \/Page\b(?!s)/g) ?? []
  ).length;

describe("the PDF", () => {
  it.each(INVOICE_LOCALES)("is made in %s, for an invoice and a credit note", async (locale) => {
    const invoice = await renderDocumentPdf(document({ locale }));
    expect(Buffer.from(invoice.subarray(0, 5)).toString()).toBe("%PDF-");
    expect(pagesOf(invoice)).toBe(1);
    const note = await renderDocumentPdf(
      document({
        locale,
        type: "credit_note",
        reference: "CRN-2026-000001",
        invoice: { reference: "INV-2026-000012", issuedOn: "2026-12-23" },
      }),
    );
    expect(pagesOf(note)).toBe(1);
  });

  it.each(INVOICE_LOCALES)("is made for a company in %s, with its rounding", async (locale) => {
    const { buyer } = document();
    const company = document({
      locale,
      buyer: { ...buyer, name: "Demo Klant NV", vatNumber: "BE 0123.456.749" },
      roundingCents: 1,
      vatCents: 83,
    });
    expect(pagesOf(await renderDocumentPdf(company))).toBe(1);
  });

  it("runs on to the next page when the lines don't fit", async () => {
    const lines = Array.from({ length: 20 }, (_, i) => line(i));
    expect(pagesOf(await renderDocumentPdf(document({ lines })))).toBe(2);
  });

  it("has every text in every language", () => {
    const keys = Object.keys(PDF_TEXTS.nl).sort();
    for (const locale of INVOICE_LOCALES) {
      expect(Object.keys(PDF_TEXTS[locale]).sort()).toEqual(keys);
      for (const [key, value] of Object.entries(PDF_TEXTS[locale])) expect(value, key).toBeTruthy();
    }
  });
});
