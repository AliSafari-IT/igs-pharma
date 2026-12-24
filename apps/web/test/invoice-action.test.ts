// igs-pharma#309: "Ask for an invoice" does nothing while the switch is off, whatever is posted.
import { beforeEach, describe, expect, it, vi } from "vitest";

const flags = { cart: true, invoices: true, companyInvoices: false };
const requestInvoice = vi.fn();

class FakeDomainError extends Error {
  constructor(
    readonly code: string,
    readonly fields?: { path: string; code: string }[],
  ) {
    super(code);
  }
}

vi.mock("@igs/config/feature-flags", () => ({ getFeatureFlags: () => flags }));
vi.mock("@igs/kernel", () => ({ isDomainError: (e: unknown) => e instanceof FakeDomainError }));
vi.mock("@igs/module-invoicing", () => ({ requestInvoice }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));
vi.mock("../src/server/cart", () => ({
  cartActor: async () => ({ actor: { type: "anonymous" }, token: undefined }),
  cartLocale: (locale: string) => locale,
}));
vi.mock("../src/server/customer", () => ({ requestOrigin: async () => ({}) }));

const { requestInvoiceAction } = await import("../src/app/[locale]/orders/[id]/invoices/actions");

const ORDER = "0199b2c0-0000-7000-8000-000000000002";
const TOKEN = "a".repeat(22);
const values = {
  kind: "private" as const,
  name: "Zoë Peeters",
  street: "Demostraat 12",
  postalCode: "1000",
  city: "Brussel",
  country: "BE",
  vatNumber: "",
};
const start = { values, errors: {}, failure: null };
const ask = (extra: Record<string, string> = {}) => {
  const form = new FormData();
  for (const [name, value] of Object.entries({ ...values, locale: "nl", orderId: ORDER, ...extra }))
    form.set(name, value);
  return requestInvoiceAction(start, form);
};

beforeEach(() => {
  Object.assign(flags, { cart: true, invoices: true, companyInvoices: false });
  requestInvoice.mockReset().mockResolvedValue({});
});

describe("asking for an invoice", () => {
  it("is a 404 while invoices or the cart are switched off", async () => {
    for (const off of [{ invoices: false }, { cart: false }]) {
      Object.assign(flags, { cart: true, invoices: true, ...off });
      await expect(ask()).rejects.toThrow("NOT_FOUND");
    }
    expect(requestInvoice).not.toHaveBeenCalled();
  });

  it("passes the status link on and goes back to the order page", async () => {
    await expect(ask({ t: TOKEN })).rejects.toThrow(
      `REDIRECT /nl/orders/${ORDER}?t=${TOKEN}#order-invoice`,
    );
    expect(requestInvoice).toHaveBeenCalledWith(
      { orderId: ORDER, cartToken: undefined, statusToken: TOKEN, buyer: values },
      { type: "anonymous" },
      { origin: {} },
    );
  });

  it("a company (#311) only while that is switched on", async () => {
    const company = { kind: "company", vatNumber: "0123456749" };
    await expect(ask(company)).rejects.toThrow("NOT_FOUND");
    expect(requestInvoice).not.toHaveBeenCalled();
    flags.companyInvoices = true;
    await expect(ask(company)).rejects.toThrow("REDIRECT");
    expect(requestInvoice.mock.calls[0]?.[0].buyer).toEqual({ ...values, ...company });
    requestInvoice.mockRejectedValue(
      new FakeDomainError("invoicing.buyer_invalid", [
        { path: "buyer.country", code: "invalid" },
        { path: "buyer.vatNumber", code: "invalid" },
      ]),
    );
    expect(await ask({ ...company, country: "NL" })).toMatchObject({
      values: { ...company, country: "NL" },
      errors: { country: "countryCompany", vatNumber: "vatNumberInvalid" },
    });
  });

  it("keeps what was typed and says what is wrong", async () => {
    requestInvoice.mockRejectedValue(
      new FakeDomainError("invoicing.buyer_invalid", [{ path: "buyer.name", code: "required" }]),
    );
    expect(await ask()).toEqual({ values, errors: { name: "nameRequired" }, failure: null });
    requestInvoice.mockRejectedValue(new FakeDomainError("invoicing.order_refunded"));
    expect(await ask()).toEqual({ values, errors: {}, failure: "failureNotPossible" });
  });
});
