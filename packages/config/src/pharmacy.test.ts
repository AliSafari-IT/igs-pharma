import { describe, expect, it } from "vitest";

import {
  PHARMACY_IDENTITY,
  type PharmacyIdentity,
  identityValues,
  isStandIn,
  normalizeBelgianVat,
  openingHoursIn,
  openingHoursLines,
  validatePharmacyDetails,
} from "./pharmacy";

const WEEK = {
  mon: [
    { open: "09:00", close: "12:30" },
    { open: "13:00", close: "18:30" },
  ],
  tue: [
    { open: "09:00", close: "12:30" },
    { open: "13:00", close: "18:30" },
  ],
  wed: [
    { open: "09:00", close: "12:30" },
    { open: "13:00", close: "18:30" },
  ],
  thu: [
    { open: "09:00", close: "12:30" },
    { open: "13:00", close: "18:30" },
  ],
  fri: [
    { open: "09:00", close: "12:30" },
    { open: "13:00", close: "18:30" },
  ],
  sat: [{ open: "09:00", close: "12:30" }],
  sun: [],
};
const EMPTY_WEEK = { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] };

describe("the pharmacy identity", () => {
  it("is marked as placeholder exactly while some value is still a bracketed stand-in", () => {
    const standIns = identityValues(PHARMACY_IDENTITY).filter(isStandIn);
    // the guard: switching `isPlaceholder` off with a stand-in left behind fails here
    expect(PHARMACY_IDENTITY.isPlaceholder).toBe(standIns.length > 0);
  });

  it("has a name and a country that are real, not stand-ins", () => {
    expect(isStandIn(PHARMACY_IDENTITY.name)).toBe(false);
    expect(isStandIn(PHARMACY_IDENTITY.address.country)).toBe(false);
  });

  it("guards every value, the VAT number included (milestone 5.1, C11)", () => {
    const values = identityValues(PHARMACY_IDENTITY);
    expect(values).toContain(PHARMACY_IDENTITY.vatNumber);
    // a real-looking identity with only the VAT number left as a stand-in still counts as a placeholder
    const real: PharmacyIdentity = {
      isPlaceholder: false,
      name: "IGS-Pharma",
      legalName: "Example Pharma BV",
      address: {
        street: "Rue Example 1",
        postalCode: "1000",
        city: "Brussels",
        country: "Belgium",
      },
      phone: "+32 2 000 00 00",
      email: "info@example.be",
      pharmacistTitular: "A. Pharmacist",
      authorisationNumber: "123456",
      vatNumber: "BE 0123.456.789",
      openingWeek: WEEK,
      openingNote: { nl: "", fr: "", de: "", en: "" },
    };
    expect(identityValues(real).filter(isStandIn)).toEqual([]);
    const almost = { ...real, vatNumber: "[VAT number]" };
    expect(identityValues(almost).filter(isStandIn)).toEqual(["[VAT number]"]);
  });

  it("holds the real pharmacist-titular and VAT number (igs-pharma#203), and still counts as a placeholder", () => {
    expect(PHARMACY_IDENTITY.pharmacistTitular).toBe("Ikram Laâroussi");
    expect(PHARMACY_IDENTITY.vatNumber).toBe("BE 0739.742.487");
    // the company's legal name (#238 item 1.7), the address, phone, e-mail, authorisation number and
    // opening hours are still to come from the owner: they stay marked stand-ins, so the identity stays a placeholder and the note stays on
    expect(identityValues(PHARMACY_IDENTITY).filter(isStandIn)).toEqual([
      "[company legal name]",
      "[street and number]",
      "[postal code]",
      "[city]",
      "[phone number]",
      "[e-mail address]",
      "[authorisation number]",
      "[opening hours]",
    ]);
    expect(PHARMACY_IDENTITY.isPlaceholder).toBe(true);
  });

  it("writes the VAT number in the display format and its Belgian check digits add up", () => {
    // "BE 0123.456.789": the country, a space, then ten digits in groups of 4, 3 and 3
    const match = /^BE (\d{4})\.(\d{3})\.(\d{3})$/.exec(PHARMACY_IDENTITY.vatNumber);
    expect(match).not.toBeNull();
    const digits = (match ?? []).slice(1).join("");
    // the last two digits are 97 minus the first eight digits modulo 97
    const check = 97 - (Number(digits.slice(0, 8)) % 97);
    expect(Number(digits.slice(8))).toBe(check);
  });

  it("recognises a stand-in by its brackets only", () => {
    expect(isStandIn("[city]")).toBe(true);
    expect(isStandIn(" [city] ")).toBe(true);
    expect(isStandIn("Brussels")).toBe(false);
    expect(isStandIn("[a] and [b]")).toBe(true); // still bracketed at both ends: treated as a stand-in
  });
});

describe("validatePharmacyDetails (igs-pharma#259)", () => {
  const real = {
    name: "IGS-Pharma",
    legalName: "  Example   Pharma BV ",
    street: "Rue Example 1",
    postalCode: "1000",
    city: "Brussels",
    phone: "+32 2 000 00 00",
    email: "Info@Example.be",
    pharmacistTitular: "Ikram Laâroussi",
    authorisationNumber: "123456",
    vatNumber: "be0739742487",
    openingWeek: WEEK,
    openingNote: { nl: "Gesloten op feestdagen", fr: "", de: "", en: "" },
    confirmed: true,
  };

  it("cleans real details and drops the placeholder mark only when confirmed", () => {
    const result = validatePharmacyDetails(real);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.identity).toMatchObject({
      isPlaceholder: false,
      legalName: "Example Pharma BV",
      email: "info@example.be",
      vatNumber: "BE 0739.742.487",
      address: { country: "Belgium", postalCode: "1000" },
    });
    const draft = validatePharmacyDetails({ ...real, confirmed: false });
    expect(draft.ok && draft.identity.isPlaceholder).toBe(true);
  });

  it("accepts stand-ins in a draft, never once confirmed", () => {
    const withStandIn = { ...real, phone: "[phone number]" };
    expect(validatePharmacyDetails({ ...withStandIn, confirmed: false }).ok).toBe(true);
    expect(validatePharmacyDetails(withStandIn)).toEqual({
      ok: false,
      issues: [{ field: "phone", code: "stand_in" }],
    });
    // the code's own starting point is a valid draft
    const start = PHARMACY_IDENTITY;
    expect(
      validatePharmacyDetails({
        ...start,
        ...start.address,
        openingWeek: EMPTY_WEEK,
        confirmed: false,
      }).ok,
    ).toBe(true);
  });

  it("refuses empty, too long, malformed and control-character values, one issue per field", () => {
    const result = validatePharmacyDetails({
      ...real,
      name: " ",
      city: "x".repeat(101),
      postalCode: "0999",
      phone: "call us",
      email: "info@",
      vatNumber: "BE 0739.742.488",
      street: "Rue\u0000Example",
      openingNote: { ...real.openingNote, de: "x".repeat(201) },
      openingWeek: {
        ...WEEK,
        tue: [{ open: "13:00", close: "12:00" }],
        sat: [{ open: "9:00", close: "12:30" }],
      },
    });
    expect(result.ok ? [] : result.issues).toEqual([
      { field: "name", code: "required" },
      { field: "street", code: "invalid" },
      { field: "postalCode", code: "invalid" },
      { field: "city", code: "too_long" },
      { field: "phone", code: "invalid" },
      { field: "email", code: "invalid" },
      { field: "vatNumber", code: "invalid" },
      { field: "openingWeek.tue", code: "invalid" },
      { field: "openingWeek.sat", code: "invalid" },
      { field: "openingNote.de", code: "too_long" },
    ]);
  });

  it("knows a Belgian VAT number by its check digits", () => {
    expect(normalizeBelgianVat("BE 0739.742.487")).toBe("BE 0739.742.487");
    expect(normalizeBelgianVat("739742487")).toBe("BE 0739.742.487");
    expect(normalizeBelgianVat("BE0739742488")).toBeNull();
    expect(normalizeBelgianVat("NL0739742487")).toBeNull();
    expect(normalizeBelgianVat("BE 2739.742.487")).toBeNull();
  });

  it("refuses overlapping or too many spans, and a confirmed week without an open day", () => {
    const overlap = {
      ...WEEK,
      mon: [
        { open: "09:00", close: "13:00" },
        { open: "12:00", close: "18:00" },
      ],
    };
    const three = {
      ...WEEK,
      wed: [
        { open: "08:00", close: "09:00" },
        { open: "10:00", close: "11:00" },
        { open: "12:00", close: "13:00" },
      ],
    };
    const bad = validatePharmacyDetails({ ...real, openingWeek: { ...overlap, wed: three.wed } });
    expect(bad.ok ? [] : bad.issues).toEqual([
      { field: "openingWeek.mon", code: "invalid" },
      { field: "openingWeek.wed", code: "invalid" },
    ]);
    expect(validatePharmacyDetails({ ...real, openingWeek: EMPTY_WEEK })).toEqual({
      ok: false,
      issues: [{ field: "openingWeek", code: "required" }],
    });
    // a draft without hours keeps the stand-in
    const draft = validatePharmacyDetails({ ...real, openingWeek: EMPTY_WEEK, confirmed: false });
    expect(draft.ok && draft.identity.openingWeek).toBeNull();
  });

  it("shows the week in the asked language, days with the same hours on one line", () => {
    const result = validatePharmacyDetails(real);
    if (!result.ok) throw new Error("expected valid");
    const identity = result.identity;
    expect(openingHoursLines(identity, "nl")).toEqual([
      { days: "ma – vr", hours: "09:00–12:30, 13:00–18:30" },
      { days: "za", hours: "09:00–12:30" },
      { days: "zo", hours: "gesloten" },
    ]);
    expect(openingHoursLines(identity, "fr").at(-1)).toEqual({ days: "dim.", hours: "fermé" });
    expect(openingHoursLines(identity, "de")[0]?.days).toBe("Mo – Fr");
    expect(openingHoursLines(identity, "en")[0]?.days).toBe("Mon – Fri");
    expect(openingHoursIn(identity, "nl")).toBe(
      "ma – vr 09:00–12:30, 13:00–18:30 · za 09:00–12:30 · zo gesloten (Gesloten op feestdagen)",
    );
    // an unknown language reads Dutch; without a week, the stand-in
    expect(openingHoursIn(identity, "xx")).toBe(openingHoursIn(identity, "nl"));
    expect(openingHoursIn(PHARMACY_IDENTITY, "fr")).toBe("[opening hours]");
    expect(identityValues(PHARMACY_IDENTITY).filter(isStandIn)).toContain("[opening hours]");
  });
});
