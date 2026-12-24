import { describe, expect, it } from "vitest";

import {
  companyTotalsOf,
  formatDocumentReference,
  isPrintable,
  parseBuyer,
  peppolIdOf,
  printable,
  unitPriceExVat,
  vatTotalsOf,
} from "./domain";

const buyer = {
  name: "Šárka Łukasz",
  street: "Kerkstraat 1 bus 2",
  postalCode: "2000",
  city: "Antwerpen",
  country: "BE",
  kind: "private",
  vatNumber: "",
} as const;
const { kind: _kind, ...tidy } = { ...buyer, vatNumber: null };

describe("the buyer", () => {
  it("is tidied", () => {
    expect(
      parseBuyer({ ...buyer, name: "  Jan   Peeters ", postalCode: "1012 ab", country: "NL" }),
    ).toEqual({
      ok: true,
      buyer: { ...tidy, name: "Jan Peeters", postalCode: "1012 AB", country: "NL" },
    });
  });

  it("names each wrong field, never its value", () => {
    expect(
      parseBuyer({
        ...buyer,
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

describe("a company (#311)", () => {
  const company = { ...buyer, kind: "company", name: "Demo Klant NV" } as const;

  it.each(["0123456749", "BE 0123.456.749", "be0123456749"])("takes the number as %s", (number) => {
    expect(parseBuyer({ ...company, vatNumber: number })).toEqual({
      ok: true,
      buyer: { ...tidy, name: "Demo Klant NV", vatNumber: "BE 0123.456.749" },
    });
  });

  it("refuses a number that is missing or wrong, and a company in another country", () => {
    const issues = (patch: object) => {
      const result = parseBuyer({ ...company, vatNumber: "0123456749", ...patch });
      return result.ok ? [] : result.issues;
    };
    expect(issues({ vatNumber: " " })).toEqual([{ field: "vatNumber", code: "required" }]);
    // the last two digits are the checksum
    for (const wrong of ["0123456748", "12345674", "NL123456789B01"]) {
      expect(issues({ vatNumber: wrong })).toEqual([{ field: "vatNumber", code: "invalid" }]);
    }
    expect(issues({ country: "NL", postalCode: "1012 AB" })).toEqual([
      { field: "country", code: "invalid" },
    ]);
  });

  it("a private person never gets one", () => {
    expect(parseBuyer({ ...buyer, vatNumber: "0123456749" })).toEqual({ ok: true, buyer: tidy });
  });

  it("has its number, without BE, as its address on Peppol", () => {
    expect(peppolIdOf("BE 0123.456.749")).toBe("0208:0123456749");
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

  it("counts a company's VAT once per rate; the rest of what was paid is the rounding", () => {
    // two products of 1 euro, 6 % included: 0.12 per line, 0.11 on the sum of 1.88
    const euro = { vatRateBp: 600, lineTotalCents: 100, vatCents: 6 };
    expect(companyTotalsOf([euro, euro])).toEqual({
      vatTotals: [{ vatRateBp: 600, baseCents: 188, vatCents: 11 }],
      vatCents: 11,
      roundingCents: 1,
    });
  });

  it("always adds up to what was paid", () => {
    for (let cents = 1; cents < 3_000; cents += 7) {
      const lines = [600, 2_100, 600, 0].map((vatRateBp, i) => {
        const lineTotalCents = cents * (i + 1);
        const vatCents = Math.round((lineTotalCents * vatRateBp) / (10_000 + vatRateBp));
        return { vatRateBp, lineTotalCents, vatCents };
      });
      const { vatTotals, vatCents, roundingCents } = companyTotalsOf(lines);
      const base = vatTotals.reduce((sum, total) => sum + total.baseCents, 0);
      expect(base + vatCents + roundingCents).toBe(cents * 10);
      expect(Math.abs(roundingCents)).toBeLessThanOrEqual(4);
    }
  });

  it("writes a unit price without VAT in up to four decimals", () => {
    const line = (lineTotalCents: number, vatCents: number, quantity: number) =>
      unitPriceExVat({ vatRateBp: 600, lineTotalCents, vatCents, quantity });
    expect(line(1_060, 60, 1)).toBe("10.00");
    expect(line(1_490, 84, 2)).toBe("7.03");
    expect(line(300, 17, 3)).toBe("0.9433");
    expect(line(212, 12, 16)).toBe("0.125");
  });
});
