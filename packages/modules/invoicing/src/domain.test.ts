import { describe, expect, it } from "vitest";

import { formatDocumentReference, isPrintable, parseBuyer, printable, vatTotalsOf } from "./domain";

const buyer = {
  name: "Šárka Łukasz",
  street: "Kerkstraat 1 bus 2",
  postalCode: "2000",
  city: "Antwerpen",
  country: "BE",
};

describe("the buyer", () => {
  it("is tidied", () => {
    expect(
      parseBuyer({ ...buyer, name: "  Jan   Peeters ", postalCode: "1012 ab", country: "NL" }),
    ).toEqual({
      ok: true,
      buyer: { ...buyer, name: "Jan Peeters", postalCode: "1012 AB", country: "NL" },
    });
  });

  it("names each wrong field, never its value", () => {
    expect(
      parseBuyer({
        name: " ",
        street: "x".repeat(129),
        postalCode: "0123",
        city: "A\nB",
        country: "US",
      }),
    ).toEqual({
      ok: false,
      issues: [
        { field: "name", code: "required" },
        { field: "street", code: "too_long" },
        { field: "city", code: "invalid" },
        { field: "country", code: "invalid" },
        { field: "postalCode", code: "invalid" },
      ],
    });
    // a name the PDF's font can't print would make a wrong document
    expect(parseBuyer({ ...buyer, name: "Иван" })).toMatchObject({ ok: false });
  });

  it.each([
    ["BE", "0999", false],
    ["LU", "L-1234", true],
    ["FR", "59000", true],
    ["DE", "5210", false],
  ])("checks the postal code of %s: %s", (country, postalCode, ok) => {
    expect(parseBuyer({ ...buyer, country, postalCode }).ok).toBe(ok);
  });
});

describe("printable text", () => {
  it("knows what the font has, and replaces the rest", () => {
    expect(isPrintable("Müller-Lüdenscheidt & Zoë €\u202f12,50")).toBe(true);
    expect(isPrintable("a\nb")).toBe(false);
    expect(printable("α-liponzuur 300 mg")).toBe("?-liponzuur 300 mg");
  });
});

describe("numbers and VAT", () => {
  it("formats a reference per type and year", () => {
    expect(formatDocumentReference("invoice", 2026, 12)).toBe("INV-2026-000012");
    expect(formatDocumentReference("credit_note", 2027, 1_234_567)).toBe("CRN-2027-1234567");
  });

  it("adds up the lines per rate", () => {
    expect(
      vatTotalsOf([
        { vatRateBp: 2_100, lineTotalCents: 1_250, vatCents: 217 },
        { vatRateBp: 600, lineTotalCents: 1_000, vatCents: 57 },
        { vatRateBp: 2_100, lineTotalCents: 495, vatCents: 86 },
      ]),
    ).toEqual([
      { vatRateBp: 600, baseCents: 943, vatCents: 57 },
      { vatRateBp: 2_100, baseCents: 1_442, vatCents: 303 },
    ]);
  });
});
