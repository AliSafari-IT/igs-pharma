"use server";

import { getFeatureFlags } from "@igs/config/feature-flags";
import { isDomainError } from "@igs/kernel";
import { BUYER_FIELDS, type BuyerField, issueInvoice } from "@igs/module-invoicing";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requestOrigin, requireStaffActor } from "../../server/actor";
import { ensureKernelConfigured } from "../../server/kernel";

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

export interface InvoiceActionState {
  readonly error?: string;
  /** What is wrong per field, as the module's codes. */
  readonly fields?: Partial<Record<BuyerField, string>>;
}

/** Issues the invoice of a paid order for a customer who asks by phone or at the counter (#309). */
export async function issue(
  _previous: InvoiceActionState,
  form: FormData,
): Promise<InvoiceActionState> {
  const actor = await requireStaffActor();
  if (!getFeatureFlags().invoices) return { error: "invoicing.switched_off" };
  await ensureKernelConfigured();
  const orderId = text(form, "orderId");
  try {
    await issueInvoice(
      {
        orderId,
        buyer: {
          name: text(form, "name"),
          street: text(form, "street"),
          postalCode: text(form, "postalCode"),
          city: text(form, "city"),
          country: text(form, "country"),
        },
      },
      actor,
      { origin: await requestOrigin() },
    );
  } catch (error) {
    if (!isDomainError(error)) throw error;
    const fields: Partial<Record<BuyerField, string>> = {};
    for (const field of BUYER_FIELDS) {
      const issue = error.fields?.find((item) => item.path === `buyer.${field}`);
      if (issue) fields[field] = issue.code;
    }
    return { error: error.code, fields };
  }
  revalidatePath("/invoices");
  redirect(`/orders/${encodeURIComponent(orderId)}?done=invoice`);
}
