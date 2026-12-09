// The back-office's launch checklist (igs-pharma#238) with the delivery query faked: shown only to
// who may set the delivery amounts, reading those through the query (which checks again, D-005), and
// a failing read never breaks the page.
import type { ResolvedActor } from "@igs/auth";
import { PHARMACY_IDENTITY } from "@igs/config";
import { useCodeRbacCatalogue } from "@igs/rbac/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fakes = {
  getDeliverySettings: vi.fn(),
  getPublicPharmacyIdentity: vi.fn(),
  logger: { error: vi.fn() },
};
vi.mock("@igs/module-orders", () => ({ getDeliverySettings: fakes.getDeliverySettings }));
vi.mock("@igs/module-pharmacy", () => ({
  getPublicPharmacyIdentity: fakes.getPublicPharmacyIdentity,
}));
vi.mock("@igs/observability/logger", () => ({ logger: fakes.logger }));

useCodeRbacCatalogue();

const load = async (member: ResolvedActor) =>
  (await import("../src/server/launch")).loadLaunchChecklist(member);

const actor = (role: string) =>
  ({
    type: "user",
    id: "0192f000-0000-7000-8000-0000000000aa",
    roles: [role],
    kind: "staff",
  }) as unknown as ResolvedActor;

beforeEach(() => {
  fakes.getDeliverySettings.mockReset();
  fakes.logger.error.mockReset();
  fakes.getDeliverySettings.mockResolvedValue({ isDefault: true });
  fakes.getPublicPharmacyIdentity.mockReset();
  fakes.getPublicPharmacyIdentity.mockResolvedValue(PHARMACY_IDENTITY);
});
afterEach(() => vi.unstubAllEnvs());

describe("loadLaunchChecklist", () => {
  it("lists every launch check for the owner, the storefront's own settings marked as checked there", async () => {
    const readiness = await load(actor("owner"));
    expect(readiness?.checks).toHaveLength(16);
    const status = (id: string) => readiness?.checks.find((c) => c.id === id)?.status;
    expect(status("payments")).toBe("elsewhere");
    expect(status("shop_switches")).toBe("elsewhere");
    expect(status("pharmacy_details")).toBe("missing");
    expect(readiness?.ready).toBe(false);
    expect(fakes.getDeliverySettings).toHaveBeenCalledOnce();
  });

  it("is left out for a member who may not set the delivery amounts, without reading anything", async () => {
    expect(await load(actor("pharmacy_assistant"))).toBeUndefined();
    expect(fakes.getDeliverySettings).not.toHaveBeenCalled();
  });

  it("survives a failing delivery read and logs it", async () => {
    fakes.getDeliverySettings.mockRejectedValue(new Error("database is down"));
    const readiness = await load(actor("owner"));
    expect(readiness?.checks.length).toBe(16);
    expect(fakes.logger.error).toHaveBeenCalledOnce();
  });

  it("takes the pharmacy details the owner saved (igs-pharma#259), and keeps the check red when they fail to load", async () => {
    fakes.getPublicPharmacyIdentity.mockResolvedValue({
      ...PHARMACY_IDENTITY,
      isPlaceholder: false,
      legalName: "IGS Pharma BV",
      address: {
        street: "Kerkstraat 1",
        postalCode: "2000",
        city: "Antwerpen",
        country: "Belgium",
      },
      phone: "+32 3 000 00 00",
      email: "info@igs-pharma.be",
      authorisationNumber: "123456",
      openingWeek: {
        mon: [{ open: "09:00", close: "18:00" }],
        tue: [],
        wed: [],
        thu: [],
        fri: [],
        sat: [],
        sun: [],
      },
      openingNote: { nl: "", fr: "", de: "", en: "" },
    });
    const ok = await load(actor("owner"));
    expect(ok?.checks.find((c) => c.id === "pharmacy_details")?.status).toBe("ok");
    fakes.getPublicPharmacyIdentity.mockRejectedValue(new Error("db down"));
    const failed = await load(actor("owner"));
    expect(failed?.checks.find((c) => c.id === "pharmacy_details")?.status).toBe("missing");
    expect(fakes.logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ source: "pharmacy_details" }),
      expect.any(String),
    );
  });
});
