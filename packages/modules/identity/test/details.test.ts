// Account details: phone, date of birth, saved addresses and the complete-your-details banner. Every
// command acts on the actor only. Real Postgres, RBAC catalogue from the database.
import { type IsolatedDatabase, createIsolatedDatabase } from "@igs/db/testing";
import { isDomainError } from "@igs/kernel";
import { type KernelTestHandles, actors, configureKernelForTests } from "@igs/kernel/testing";
import { createAuditPort, registerAuditAction } from "@igs/module-audit";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  ADDRESS_MAX,
  addressProblems,
  birthDateProblem,
  detailsCompletion,
  getOwnDetails,
  loadRbacCatalogue,
  makeOwnAddressPrimary,
  normalisePhone,
  registerAuditActions,
  removeOwnAddress,
  saveOwnAddress,
  showDetailsBanner,
  snoozeDetailsBanner,
  streetLine,
  updateOwnProfile,
} from "../src";
import { customerAddresses, customerProfiles, users } from "../src/schema";

let iso: IsolatedDatabase;
let kernel: KernelTestHandles;

beforeAll(async () => {
  iso = await createIsolatedDatabase();
  await loadRbacCatalogue(iso.db);
  registerAuditActions(registerAuditAction);
});
afterAll(async () => {
  await iso?.drop();
});
beforeEach(() => {
  kernel = configureKernelForTests({ db: iso.db, audit: createAuditPort() });
  kernel.clock.set(new Date());
});

async function customer(status: "active" | "suspended" = "active") {
  const [user] = await iso.db
    .insert(users)
    .values({ name: "Ann", email: `${crypto.randomUUID()}@example.test`, status })
    .returning({ id: users.id });
  if (!user) throw new Error("insert failed");
  return {
    id: user.id,
    actor: actors.user({ id: user.id, roles: ["customer"], kind: "customer" }),
  };
}

const codeOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    if (isDomainError(error)) return error.code;
    throw error;
  }
  return "ok";
};

const HOME = {
  label: "Home",
  street: "Bosniëstraat",
  houseNumber: "104",
  box: "",
  postalCode: "1060",
  city: "Sint-Gillis",
};

describe("rules", () => {
  it("normalises a phone number and checks a date of birth", () => {
    expect(normalisePhone("+32 470 12.34/56")).toBe("+32470123456");
    const today = new Date("2026-12-12T10:00:00Z");
    expect(birthDateProblem("1981-02-29", today)).toBe("birthDateInvalid");
    expect(birthDateProblem("1980-02-28", today)).toBeNull();
    expect(birthDateProblem("2027-01-01", today)).toBe("birthDateFuture");
    expect(birthDateProblem("1899-12-31", today)).toBe("birthDateTooOld");
    expect(birthDateProblem("12/02/1980", today)).toBe("birthDateInvalid");
  });

  it("lists address problems by field and writes the street line", () => {
    expect(addressProblems(HOME)).toEqual({});
    expect(addressProblems({ ...HOME, street: " ", postalCode: "0123", houseNumber: "" })).toEqual({
      street: "streetRequired",
      houseNumber: "houseNumberRequired",
      postalCode: "postalCodeInvalid",
    });
    expect(streetLine({ street: "Rue Haute", houseNumber: "5", box: "2" })).toBe(
      "Rue Haute 5 bus 2",
    );
  });

  it("asks for an address only while home delivery is on; the banner respects Later", () => {
    const none = { phone: null, addresses: [], birthDate: null, bannerSnoozedUntil: null };
    expect(detailsCompletion(none, { addressRequired: false }).missing).toEqual(["phone"]);
    expect(detailsCompletion(none, { addressRequired: true }).missing).toEqual([
      "phone",
      "address",
    ]);
    const now = new Date("2026-12-12T10:00:00Z");
    expect(showDetailsBanner(none, { addressRequired: false, now })).toBe(true);
    const snoozed = { ...none, bannerSnoozedUntil: new Date("2026-12-13T00:00:00Z") };
    expect(showDetailsBanner(snoozed, { addressRequired: false, now })).toBe(false);
    const done = { ...none, phone: "+32470123456" };
    expect(showDetailsBanner(done, { addressRequired: false, now })).toBe(false);
  });
});

describe("identity.self.profile.update with phone and date of birth", () => {
  it("saves, normalises and clears them, and audits flags only", async () => {
    const { id, actor } = await customer();
    await updateOwnProfile({ phone: "+32 470 12 34 56", birthDate: "1985-06-01" }, actor);
    expect(await getOwnDetails({}, actor)).toMatchObject({
      phone: "+32470123456",
      birthDate: "1985-06-01",
    });
    await updateOwnProfile({ birthDate: null }, actor);
    const [row] = await iso.db
      .select()
      .from(customerProfiles)
      .where(eq(customerProfiles.userId, id));
    expect(row).toMatchObject({ phone: "+32470123456", birthDate: null });

    const events = await iso.sql<{ data: Record<string, unknown> }[]>`
      SELECT data FROM audit.events WHERE entity_id = ${id} ORDER BY seq`;
    expect(events[0]?.data).toMatchObject({ phoneChanged: true, birthDateChanged: true });
    expect(JSON.stringify(events)).not.toContain("470");
  });

  it("refuses a bad phone or a date in the future", async () => {
    const { actor } = await customer();
    expect(await codeOf(updateOwnProfile({ phone: "12" }, actor))).toBe("kernel.validation_failed");
    expect(await codeOf(updateOwnProfile({ birthDate: "2999-01-01" }, actor))).toBe(
      "kernel.validation_failed",
    );
  });
});

describe("saved addresses", () => {
  it("the first address is primary; makePrimary moves the mark; Later hides the banner", async () => {
    const { actor } = await customer();
    const { addressId: home } = await saveOwnAddress(HOME, actor);
    const { addressId: work } = await saveOwnAddress(
      { ...HOME, label: "Work", street: "Rue Haute", box: "2" },
      actor,
    );
    let details = await getOwnDetails({}, actor);
    expect(details.addresses.map((a) => [a.id, a.isPrimary])).toEqual([
      [home, true],
      [work, false],
    ]);
    expect(details.addresses[1]).toMatchObject({ box: "2", geocodeStatus: "pending" });

    await makeOwnAddressPrimary({ addressId: work }, actor);
    details = await getOwnDetails({}, actor);
    expect(details.addresses[0]).toMatchObject({ id: work, isPrimary: true });

    await snoozeDetailsBanner({}, actor);
    details = await getOwnDetails({}, actor);
    expect(details.bannerSnoozedUntil?.getTime()).toBeGreaterThan(Date.now());
  });

  it("an edit of the location resets geocoding; a label change keeps it", async () => {
    const { actor } = await customer();
    const { addressId } = await saveOwnAddress(HOME, actor);
    await iso.db
      .update(customerAddresses)
      .set({ geocodeStatus: "ok", latitude: 50.83, longitude: 4.34 })
      .where(eq(customerAddresses.id, addressId));
    await saveOwnAddress({ ...HOME, label: "Thuis", addressId }, actor);
    let [row] = (await getOwnDetails({}, actor)).addresses;
    expect(row).toMatchObject({ label: "Thuis", geocodeStatus: "ok", latitude: 50.83 });
    await saveOwnAddress({ ...HOME, houseNumber: "106", addressId }, actor);
    [row] = (await getOwnDetails({}, actor)).addresses;
    expect(row).toMatchObject({ geocodeStatus: "pending", latitude: null, longitude: null });
  });

  it("removing the primary promotes the oldest other one", async () => {
    const { actor } = await customer();
    const { addressId: first } = await saveOwnAddress(HOME, actor);
    const { addressId: second } = await saveOwnAddress({ ...HOME, houseNumber: "2" }, actor);
    await saveOwnAddress({ ...HOME, houseNumber: "3" }, actor);
    await removeOwnAddress({ addressId: first }, actor);
    const details = await getOwnDetails({}, actor);
    expect(details.addresses).toHaveLength(2);
    expect(details.addresses[0]).toMatchObject({ id: second, isPrimary: true });
  });

  it("never reaches another customer's address, and stops at the limit", async () => {
    const mine = await customer();
    const other = await customer();
    const { addressId } = await saveOwnAddress(HOME, other.actor);
    expect(await codeOf(removeOwnAddress({ addressId }, mine.actor))).toBe(
      "identity.address_not_found",
    );
    expect(await codeOf(saveOwnAddress({ ...HOME, addressId }, mine.actor))).toBe(
      "identity.address_not_found",
    );
    expect(await codeOf(makeOwnAddressPrimary({ addressId }, mine.actor))).toBe(
      "identity.address_not_found",
    );
    for (let i = 0; i < ADDRESS_MAX; i++) await saveOwnAddress(HOME, mine.actor);
    expect(await codeOf(saveOwnAddress(HOME, mine.actor))).toBe("identity.address_limit");
  });

  it("is refused to staff, anonymous and a suspended customer", async () => {
    const staff = actors.user({ roles: ["owner"], kind: "staff" });
    expect(await codeOf(saveOwnAddress(HOME, staff))).toBe("kernel.forbidden");
    expect(await codeOf(getOwnDetails({}, actors.anonymous()))).toBe("kernel.forbidden");
    const { actor } = await customer("suspended");
    expect(await codeOf(saveOwnAddress(HOME, actor))).toBe("identity.user_not_found");
  });
});
