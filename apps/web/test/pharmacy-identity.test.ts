// The storefront's reader of the pharmacy details (igs-pharma#259): at most one read a minute, the
// last good details when the database fails, the stand-ins (a placeholder: the shop stays closed)
// without any.
import { PHARMACY_IDENTITY } from "@igs/config";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.unmock("../src/server/pharmacy");
const logger = { error: vi.fn(), info: vi.fn() };
vi.mock("@igs/observability/logger", () => ({ logger }));
vi.mock("../src/server/kernel", () => ({ ensureKernelConfigured: vi.fn(async () => {}) }));
vi.mock("../src/server/storefront", () => ({
  STOREFRONT_ACTOR: { type: "system", id: "storefront", roles: [] },
}));
const loadPharmacyDetails = vi.fn();
vi.mock("@igs/module-pharmacy", () => ({
  getPublicPharmacyIdentity: async () => (await loadPharmacyDetails()).identity,
}));

const SAVED = { ...PHARMACY_IDENTITY, isPlaceholder: false, phone: "+32 3 000 00 00" };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-09T10:00:00Z"));
  loadPharmacyDetails.mockReset();
  logger.error.mockReset();
});
afterEach(() => vi.useRealTimers());

const reader = async () => {
  const mod = await import("../src/server/pharmacy");
  mod.resetPharmacyIdentityCache();
  return mod.pharmacyIdentity;
};

describe("pharmacyIdentity", () => {
  it("reads the saved details once a minute, and once for concurrent callers", async () => {
    loadPharmacyDetails.mockResolvedValue({ identity: SAVED });
    const read = await reader();
    const [a, b] = await Promise.all([read(), read()]);
    expect(a).toBe(SAVED);
    expect(b).toBe(SAVED);
    await read();
    expect(loadPharmacyDetails).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(61_000);
    // a stale copy is returned at once while a fresh read runs in the background
    const fresher = { ...SAVED, phone: "+32 3 999 99 99" };
    loadPharmacyDetails.mockResolvedValue({ identity: fresher });
    expect(await read()).toBe(SAVED);
    expect(loadPharmacyDetails).toHaveBeenCalledTimes(2);
    await vi.waitFor(async () => expect(await read()).toBe(fresher));
  });

  it("bounds the first wait when asked (the proxy): the stand-ins after the limit, the details later", async () => {
    let finish: (value: unknown) => void = () => {};
    loadPharmacyDetails.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const read = await reader();
    const waiting = read({ maxWaitMs: 250 });
    vi.advanceTimersByTime(250);
    expect(await waiting).toBe(PHARMACY_IDENTITY);
    finish({ identity: SAVED });
    await vi.waitFor(async () => expect(await read()).toBe(SAVED));
  });

  it("keeps the last good details when the database fails, and retries after a few seconds", async () => {
    loadPharmacyDetails.mockResolvedValueOnce({ identity: SAVED });
    const read = await reader();
    await read();
    vi.advanceTimersByTime(61_000);
    loadPharmacyDetails.mockRejectedValue(new Error("db down"));
    expect(await read()).toBe(SAVED);
    await vi.waitFor(() => expect(logger.error).toHaveBeenCalledOnce());
    expect(await read()).toBe(SAVED);
    expect(loadPharmacyDetails).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(6_000);
    expect(await read()).toBe(SAVED);
    expect(loadPharmacyDetails).toHaveBeenCalledTimes(3);
  });

  it("fails closed: without any good read it shows the stand-ins, which are a placeholder", async () => {
    loadPharmacyDetails.mockRejectedValue(new Error("db down"));
    const read = await reader();
    const identity = await read();
    expect(identity).toBe(PHARMACY_IDENTITY);
    expect(identity.isPlaceholder).toBe(true);
  });
});
