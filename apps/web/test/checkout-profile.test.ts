// What the checkout form is filled in with (account-details work, PR 2): a signed-in customer's own
// account and details, read through the identity queries as that customer; nothing for a guest, and
// an empty form rather than a failed checkout when the queries fail.
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  calls: [] as { name: string; actor: unknown }[],
  phone: "0484995707" as string | null,
  addresses: [] as Record<string, unknown>[],
  fail: false,
}));

vi.mock("@igs/observability/logger", () => ({ logger: { error: () => undefined } }));
vi.mock("@igs/module-identity", () => ({
  getOwnAccount: async (_input: unknown, actor: unknown) => {
    state.calls.push({ name: "account", actor });
    if (state.fail) throw new Error("db down");
    return { name: "Ali Outllok", email: "ali@example.be", emailVerified: true, locale: "nl" };
  },
  getOwnDetails: async (_input: unknown, actor: unknown) => {
    state.calls.push({ name: "details", actor });
    return {
      phone: state.phone,
      birthDate: "2001-01-01",
      bannerSnoozedUntil: null,
      addresses: state.addresses,
    };
  },
  streetLine: (a: { street: string; houseNumber: string; box: string | null }) =>
    `${a.street} ${a.houseNumber}${a.box ? ` bus ${a.box}` : ""}`,
}));

const { checkoutProfile } = await import("../src/server/checkout-profile");

const customer = { type: "user", id: "u-1", roles: [], kind: "customer" } as const;
const address = (street: string, isPrimary: boolean) => ({
  street,
  houseNumber: "1",
  box: null,
  postalCode: "1000",
  city: "Brussel",
  isPrimary,
});

beforeEach(() => {
  Object.assign(state, { calls: [], phone: "0484995707", addresses: [], fail: false });
});

describe("checkoutProfile", () => {
  it("reads nothing for a guest", async () => {
    expect(
      await checkoutProfile({ type: "anonymous", id: "storefront-guest", roles: [] }),
    ).toBeNull();
    expect(state.calls).toEqual([]);
  });

  it("gives a customer's name, e-mail and phone, read as that customer", async () => {
    expect(await checkoutProfile(customer)).toEqual({
      name: "Ali Outllok",
      email: "ali@example.be",
      phone: "0484995707",
      address: null,
    });
    expect(state.calls.map((call) => call.actor)).toEqual([customer, customer]);
  });

  it("takes the primary address, its street as one line", async () => {
    state.addresses = [address("Kerkstraat", false), address("Rue Neuve", true)];
    expect((await checkoutProfile(customer))?.address).toEqual({
      street: "Rue Neuve 1",
      postalCode: "1000",
      city: "Brussel",
    });
  });

  it("opens an empty form when the queries fail", async () => {
    state.fail = true;
    expect(await checkoutProfile(customer)).toBeNull();
  });
});
