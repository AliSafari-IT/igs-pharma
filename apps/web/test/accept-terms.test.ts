// The server-side check of the terms (igs-pharma#305): a signed-in customer without a saved acceptance
// never reaches an account page, whatever the sign-in mode; accepting saves the version the SERVER
// looked up and goes on to the page they wanted.
import { beforeEach, describe, expect, it, vi } from "vitest";

const actor = { type: "user", id: "ann" };
let session: { actor: typeof actor } | null = { actor };
let acceptances: unknown[] = [];
const acceptOwnTerms = vi.fn(async () => {});

vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  // no request to memoise per in a unit test
  cache: (fn: unknown) => fn,
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`);
  },
  notFound: () => {
    throw new Error("not-found");
  },
}));
// the real kernel opens the database client; only the error check is used here
vi.mock("@igs/kernel", () => ({ isDomainError: () => false }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@igs/auth", () => ({
  resolveCustomerSession: async () => session,
  customerSessionIsStaff: async () => false,
}));
vi.mock("@igs/module-identity", () => ({
  getOwnTermsAcceptances: async () => acceptances,
  acceptOwnTerms,
}));
vi.mock("../src/server/kernel", () => ({ ensureKernelConfigured: async () => {} }));
vi.mock("../src/server/account", () => ({ accountLocale: (locale: string) => locale }));
vi.mock("../src/server/legal", () => ({ currentTermsVersion: async () => 7 }));

const { requireCustomer, requireSignedInCustomer } = await import("../src/server/customer");
const { acceptTerms } = await import("../src/app/[locale]/account/terms/actions");

beforeEach(() => {
  session = { actor };
  acceptances = [];
  acceptOwnTerms.mockClear();
});

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
};

describe("requireCustomer", () => {
  it("sends a customer without a saved acceptance to the terms, and back afterwards", async () => {
    await expect(requireCustomer("fr", "/account/orders")).rejects.toThrow(
      "redirect:/fr/account/terms?next=%2Faccount%2Forders",
    );
    await expect(requireCustomer("nl")).rejects.toThrow("redirect:/nl/account/terms");
    // the terms page itself must stay reachable
    expect(await requireSignedInCustomer("fr")).toBe(session);
  });

  it("lets a customer with a saved acceptance through", async () => {
    acceptances = [{ termsVersion: null, locale: "nl", acceptedAt: new Date() }];
    expect(await requireCustomer("nl", "/account")).toBe(session);
  });

  it("asks someone who is signed out to sign in first", async () => {
    session = null;
    await expect(requireCustomer("nl", "/account")).rejects.toThrow(
      "redirect:/nl/account/sign-in?next=%2Faccount",
    );
  });
});

describe("the accept action", () => {
  it("saves the version the server looked up, never one from the form", async () => {
    await expect(
      acceptTerms(
        form({ locale: "de", next: "/account/orders", acceptTerms: "on", termsVersion: "1" }),
      ),
    ).rejects.toThrow("redirect:/de/account/orders");
    expect(acceptOwnTerms).toHaveBeenCalledWith(
      { termsVersion: 7, locale: "de" },
      actor,
      expect.anything(),
    );
  });

  it("refuses an empty box and saves nothing", async () => {
    await expect(acceptTerms(form({ locale: "nl", next: "/account/orders" }))).rejects.toThrow(
      "redirect:/nl/account/terms?error=required&next=%2Faccount%2Forders",
    );
    expect(acceptOwnTerms).not.toHaveBeenCalled();
  });

  it("never goes on to another site", async () => {
    await expect(
      acceptTerms(form({ locale: "nl", next: "//evil.example", acceptTerms: "on" })),
    ).rejects.toThrow(/^redirect:\/nl\/account$/);
  });
});
