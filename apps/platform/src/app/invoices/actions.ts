"use server";

import { getFeatureFlags } from "@igs/config/feature-flags";
import { isDomainError } from "@igs/kernel";
import {
  BUYER_FIELDS,
  type BuyerField,
  issueInvoice,
  retryTransmission,
} from "@igs/module-invoicing";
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
  const flags = getFeatureFlags();
  if (!flags.invoices) return { error: "invoicing.switched_off" };
  const kind = text(form, "kind") === "company" ? "company" : "private";
  if (kind === "company" && !flags.companyInvoices) {
    return { error: "invoicing.companies_switched_off" };
  }
  await ensureKernelConfigured();
  const orderId = text(form, "orderId");
  try {
    await issueInvoice(
      {
        orderId,
        buyer: {
          kind,
          name: text(form, "name"),
          street: text(form, "street"),
          postalCode: text(form, "postalCode"),
          city: text(form, "city"),
          country: text(form, "country"),
          vatNumber: text(form, "vatNumber"),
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

/**
 * Sends a company's document that stopped over Peppol again (#311). Whatever the switch says: a
 * document that exists still has to reach the company.
 */
export async function sendAgain(
  _previous: InvoiceActionState,
  form: FormData,
): Promise<InvoiceActionState> {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  try {
    await retryTransmission({ documentId: text(form, "documentId") }, actor, {
      origin: await requestOrigin(),
    });
  } catch (error) {
    if (!isDomainError(error)) throw error;
    return { error: error.code };
  }
  // the list shows it as waiting, without the button
  revalidatePath("/invoices");
  return {};
}
