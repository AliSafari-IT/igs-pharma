// The pharmacy's public details (igs-pharma#259) on real Postgres, with the RBAC catalogue loaded from
// the database and the real audit port: who may set them, the fresh passkey check, the validation, the
// version check, confirmation and the audit (field names only).
import { randomUUID } from "node:crypto";

import { PHARMACY_IDENTITY } from "@igs/config";
import { type IsolatedDatabase, createIsolatedDatabase } from "@igs/db/testing";
import { type Actor, isDomainError } from "@igs/kernel";
import { type KernelTestHandles, configureKernelForTests } from "@igs/kernel/testing";
import { createAuditPort, registerAuditAction } from "@igs/module-audit";
import { loadRbacCatalogue } from "@igs/module-identity";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  getPharmacyDetails,
  getPublicPharmacyIdentity,
  loadPharmacyDetails,
  registerAuditActions,
  setPharmacyDetails,
} from "../src";

let iso: IsolatedDatabase;
let kernel: KernelTestHandles;
let now: Date;

beforeAll(async () => {
  iso = await createIsolatedDatabase();
  await loadRbacCatalogue(iso.db);
  registerAuditActions(registerAuditAction);
});
afterAll(async () => {
  await iso?.drop();
});
beforeEach(async () => {
  kernel = configureKernelForTests({ db: iso.db, audit: createAuditPort() });
  now = new Date();
  kernel.clock.set(now);
  await iso.sql`DELETE FROM pharmacy.details`;
});

const MINUTE = 60_000;

const staff = (roles: string[], checkedMinutesAgo: number | null = 1): Actor => ({
  type: "user",
  id: randomUUID(),
  roles,
  kind: "staff",
  mfaVerified: true,
  passkeyCheckedAt:
    checkedMinutesAgo === null ? null : new Date(now.getTime() - checkedMinutesAgo * MINUTE),
});

const codeOf = async (promise: Promise<unknown>): Promise<string> => {
  try {
    await promise;
  } catch (error) {
    if (isDomainError(error)) return error.code;
    throw error;
  }
  return "no error";
};

const REAL = {
  name: "IGS-Pharma",
  legalName: "IGS Pharma BV",
  street: "Kerkstraat 1",
  postalCode: "2000",
  city: "Antwerpen",
  phone: "+32 3 000 00 00",
  email: "Info@IGS-Pharma.be",
  pharmacistTitular: "Ikram Laâroussi",
  authorisationNumber: "AFMPS 123456",
  vatNumber: "BE0739742487",
  openingWeek: {
    mon: [{ open: "09:00", close: "18:00" }],
    tue: [{ open: "09:00", close: "18:00" }],
    wed: [{ open: "09:00", close: "18:00" }],
    thu: [{ open: "09:00", close: "18:00" }],
    fri: [{ open: "09:00", close: "18:00" }],
    sat: [{ open: "09:00", close: "12:30" }],
    sun: [],
  },
  openingNote: { nl: "", fr: "", de: "", en: "" },
  confirmed: true,
  expectedVersion: 0,
};

describe("the details in force", () => {
  it("are the code's stand-ins until the owner saves, and say so", async () => {
    expect(await loadPharmacyDetails(iso.db)).toEqual({
      identity: PHARMACY_IDENTITY,
      isDefault: true,
      version: 0,
      updatedAt: null,
    });
  });
});

describe("pharmacy.details.public", () => {
  it("lets anyone read what the shop shows, and nothing else", async () => {
    const visitor: Actor = { type: "anonymous", id: randomUUID(), roles: [] };
    expect(await getPublicPharmacyIdentity({}, visitor)).toEqual(PHARMACY_IDENTITY);
    await setPharmacyDetails(REAL, staff(["owner"]));
    const shown = await getPublicPharmacyIdentity({}, visitor);
    expect(shown).toMatchObject({ isPlaceholder: false, phone: REAL.phone });
    // no version, author or timestamp leaves through the public read
    expect(Object.keys(shown)).not.toContain("version");
  });
});

describe("pharmacy.details.set", () => {
  it("saves the owner's confirmed details, cleaned, versioned and audited by field name", async () => {
    const owner = staff(["owner"]);
    expect(await setPharmacyDetails(REAL, owner)).toEqual({ version: 1 });
    const saved = await getPharmacyDetails({}, owner);
    expect(saved).toMatchObject({
      isDefault: false,
      version: 1,
      identity: {
        isPlaceholder: false,
        email: "info@igs-pharma.be",
        vatNumber: "BE 0739.742.487",
        openingWeek: REAL.openingWeek,
        address: {
          street: "Kerkstraat 1",
          postalCode: "2000",
          city: "Antwerpen",
          country: "Belgium",
        },
      },
    });
    await setPharmacyDetails(
      {
        ...REAL,
        phone: "+32 3 111 11 11",
        openingWeek: { ...REAL.openingWeek, sat: [] },
        openingNote: { ...REAL.openingNote, en: "Closed on public holidays" },
        expectedVersion: 1,
      },
      owner,
    );
    const audit = await iso.sql<{ action: string; data: Record<string, unknown> }[]>`
      SELECT action, data FROM audit.events WHERE entity_type = 'pharmacy_details' ORDER BY seq`;
    expect(new Set(audit.map((row) => row.action))).toEqual(new Set(["pharmacy.details.set"]));
    expect(audit.at(-1)?.data).toEqual({
      changed: "phone,openingWeek.sat,openingNote.en",
      confirmed: true,
      previousConfirmed: true,
      version: 2,
    });
    // the audit names fields, never their values
    expect(JSON.stringify(audit)).not.toContain("+32");
  });

  it("keeps a draft with stand-ins as a placeholder, and refuses stand-ins once confirmed", async () => {
    const owner = staff(["owner"]);
    const draft = { ...REAL, phone: "[phone number]", confirmed: false };
    await setPharmacyDetails(draft, owner);
    expect((await loadPharmacyDetails(iso.db)).identity.isPlaceholder).toBe(true);
    const refused = await setPharmacyDetails(
      { ...draft, confirmed: true, expectedVersion: 1 },
      owner,
    ).catch((error: unknown) => error);
    expect(isDomainError(refused) && refused.code).toBe("pharmacy.details_invalid");
    expect(isDomainError(refused) && refused.fields).toEqual([{ path: "phone", code: "stand_in" }]);
  });

  it("refuses malformed values before asking for the passkey, and changes nothing", async () => {
    const stale = staff(["owner"], 30);
    expect(await codeOf(setPharmacyDetails({ ...REAL, vatNumber: "BE 0739.742.488" }, stale))).toBe(
      "pharmacy.details_invalid",
    );
    expect(await codeOf(setPharmacyDetails(REAL, stale))).toBe("identity.fresh_mfa_required");
    expect(await codeOf(setPharmacyDetails(REAL, staff(["owner"], null)))).toBe(
      "identity.fresh_mfa_required",
    );
    expect((await loadPharmacyDetails(iso.db)).isDefault).toBe(true);
  });

  it("is the owner's alone", async () => {
    for (const roles of [["pharmacist_titular"], ["pharmacy_assistant"], ["customer_service"]]) {
      expect(await codeOf(setPharmacyDetails(REAL, staff(roles))), roles[0]).toBe(
        "kernel.forbidden",
      );
      expect(await codeOf(getPharmacyDetails({}, staff(roles))), roles[0]).toBe("kernel.forbidden");
    }
    expect(
      await codeOf(
        setPharmacyDetails(REAL, {
          type: "user",
          id: randomUUID(),
          roles: ["customer"],
          kind: "customer",
        }),
      ),
    ).toBe("kernel.forbidden");
  });

  it("never overwrites a save made in between", async () => {
    const owner = staff(["owner"]);
    await setPharmacyDetails(REAL, owner);
    expect(
      await codeOf(setPharmacyDetails({ ...REAL, city: "Gent", postalCode: "9000" }, owner)),
    ).toBe("pharmacy.details_stale");
    expect((await loadPharmacyDetails(iso.db)).identity.address.city).toBe("Antwerpen");
  });

  it("the database refuses a second row and empty values even past the command", async () => {
    await setPharmacyDetails(REAL, staff(["owner"]));
    await expect(
      iso.sql`INSERT INTO pharmacy.details (key, name, legal_name, street, postal_code, city, phone, email,
        pharmacist_titular, authorisation_number, vat_number, updated_by_type, updated_by_id)
        VALUES ('other', 'a', 'a', 'a', 'a', 'a', 'a', 'a', 'a', 'a', 'a', 'user', 'x')`,
    ).rejects.toThrow(/details_key_check/);
    await expect(iso.sql`UPDATE pharmacy.details SET name = ''`).rejects.toThrow(
      /details_lengths_check/,
    );
    await expect(iso.sql`UPDATE pharmacy.details SET opening_week = '[]'::jsonb`).rejects.toThrow(
      /details_opening_week_check/,
    );
  });
});
