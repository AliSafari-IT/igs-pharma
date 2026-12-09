import { describe, expect, it } from "vitest";

import {
  PHARMACY_IDENTITY,
  type PharmacyIdentity,
  identityValues,
  isStandIn,
  normalizeBelgianVat,
  openingHoursIn,
  validatePharmacyDetails,
} from "./pharmacy";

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
      openingHours: {
        nl: "Ma-vr 9:00-18:00",
        fr: "Lu-ve 9:00-18:00",
        de: "Mo-Fr 9:00-18:00",
        en: "Mon-Fri 9:00-18:00",
      },
    };
    expect(identityValues(real).filter(isStandIn)).toEqual([]);
    const almost = { ...real, vatNumber: "[VAT number]" };
    expect(identityValues(almost).filter(isStandIn)).toEqual(["[VAT number]"]);
  });

  it("holds the real pharmacist-titular and VAT number (igs-pharma#203), and still counts as a placeholder", () => {
    expect(PHARMACY_IDENTITY.pharmacistTitular).toBe("Djavad Salehi");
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
      "[opening hours]",
      "[opening hours]",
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
    pharmacistTitular: "Djavad Salehi",
    authorisationNumber: "123456",
    vatNumber: "be0739742487",
    openingHours: { nl: "Ma-vr 9-18", fr: "Lu-ve 9-18", de: "Mo-Fr 9-18", en: "Mon-Fri 9-18" },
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
      openingHours: { ...real.openingHours, de: "" },
    });
    expect(result.ok ? [] : result.issues).toEqual([
      { field: "name", code: "required" },
      { field: "street", code: "invalid" },
      { field: "postalCode", code: "invalid" },
      { field: "city", code: "too_long" },
      { field: "phone", code: "invalid" },
      { field: "email", code: "invalid" },
      { field: "vatNumber", code: "invalid" },
      { field: "openingHours.de", code: "required" },
    ]);
  });

  it("knows a Belgian VAT number by its check digits", () => {
    expect(normalizeBelgianVat("BE 0739.742.487")).toBe("BE 0739.742.487");
    expect(normalizeBelgianVat("739742487")).toBe("BE 0739.742.487");
    expect(normalizeBelgianVat("BE0739742488")).toBeNull();
    expect(normalizeBelgianVat("NL0739742487")).toBeNull();
    expect(normalizeBelgianVat("BE 2739.742.487")).toBeNull();
  });

  it("gives the opening hours in the asked language, Dutch otherwise", () => {
    const identity = { ...PHARMACY_IDENTITY, openingHours: real.openingHours };
    expect(openingHoursIn(identity, "fr")).toBe("Lu-ve 9-18");
    expect(openingHoursIn(identity, "xx")).toBe("Ma-vr 9-18");
  });
});
