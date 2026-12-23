// igs-pharma#309: staff can't issue an invoice while the switch is off, whatever is posted.
import { describe, expect, it, vi } from "vitest";

const flags = { invoices: false };
const issueInvoice = vi.fn().mockResolvedValue({});

vi.mock("@igs/config/feature-flags", () => ({ getFeatureFlags: () => flags }));
vi.mock("@igs/module-invoicing", async (original) => ({
  ...(await original<typeof import("@igs/module-invoicing")>()),
  issueInvoice,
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

const { issue } = await import("../src/app/invoices/actions");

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
});
