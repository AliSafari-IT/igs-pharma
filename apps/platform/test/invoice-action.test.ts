// igs-pharma#309: staff can't issue an invoice while the switch is off, whatever is posted.
import { forbidden } from "@igs/kernel";
import { describe, expect, it, vi } from "vitest";

const flags = { invoices: false, companyInvoices: false };
const issueInvoice = vi.fn().mockResolvedValue({});
const retryTransmission = vi.fn();

vi.mock("@igs/config/feature-flags", () => ({ getFeatureFlags: () => flags }));
vi.mock("@igs/module-invoicing", async (original) => ({
  ...(await original<typeof import("@igs/module-invoicing")>()),
  issueInvoice,
  retryTransmission,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));
vi.mock("../src/server/actor", () => ({
  requireStaffActor: async () => ({ id: "staff", roles: ["owner"] }),
  requestOrigin: async () => ({}),
}));
vi.mock("../src/server/kernel", () => ({ ensureKernelConfigured: async () => {} }));

const { issue, sendAgain } = await import("../src/app/invoices/actions");

describe("issuing an invoice", () => {
  const form = new FormData();
  form.set("orderId", "o-1");

  it("is refused while invoices are switched off, and works once they are on", async () => {
    expect(await issue({}, form)).toEqual({ error: "invoicing.switched_off" });
    expect(issueInvoice).not.toHaveBeenCalled();
    flags.invoices = true;
    await expect(issue({}, form)).rejects.toThrow("REDIRECT /orders/o-1?done=invoice");
    expect(issueInvoice).toHaveBeenCalledOnce();
  });

  it("for a company (#311) is refused while that is switched off", async () => {
    flags.invoices = true;
    issueInvoice.mockClear();
    const company = new FormData();
    for (const [name, value] of [
      ["orderId", "o-1"],
      ["kind", "company"],
      ["vatNumber", "0123456749"],
    ] as const) {
      company.set(name, value);
    }
    expect(await issue({}, company)).toEqual({ error: "invoicing.companies_switched_off" });
    expect(issueInvoice).not.toHaveBeenCalled();
    flags.companyInvoices = true;
    await expect(issue({}, company)).rejects.toThrow("REDIRECT");
    expect(issueInvoice.mock.calls[0]?.[0].buyer).toMatchObject({
      kind: "company",
      vatNumber: "0123456749",
    });
  });
});

describe("sending again (#311)", () => {
  it("works whatever the switches say, and reports a refusal", async () => {
    Object.assign(flags, { invoices: false, companyInvoices: false });
    const form = new FormData();
    form.set("documentId", "d-1");
    expect(await sendAgain({}, form)).toEqual({});
    expect(retryTransmission.mock.calls[0]?.[0]).toEqual({ documentId: "d-1" });
    retryTransmission.mockRejectedValue(forbidden("kernel.forbidden"));
    expect(await sendAgain({}, form)).toEqual({ error: "kernel.forbidden" });
  });
});
