"use server";

import { getFeatureFlags } from "@igs/config/feature-flags";
import { isDomainError } from "@igs/kernel";
import { requestInvoice } from "@igs/module-invoicing";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";

import { statusTokenOf, uuidOf } from "../../../../../lib/checkout-area";
import {
  type InvoiceState,
  type InvoiceValues,
  invoiceErrors,
  invoiceFailureOf,
} from "../../../../../lib/invoice-area";
import { cartActor, cartLocale } from "../../../../../server/cart";
import { requestOrigin } from "../../../../../server/customer";

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/**
 * "Ask for an invoice" on the order page (igs-pharma#309). Only the order, the status link and the
 * buyer's name and address travel in the form; who may open the order, the lines and the amounts are
 * the server's. Asking again for an order that has its invoice changes nothing and shows that one.
 */
export async function requestInvoiceAction(
  _previous: InvoiceState,
  form: FormData,
): Promise<InvoiceState> {
  const flags = getFeatureFlags();
  const orderId = uuidOf(form.get("orderId"));
  if (!flags.cart || !flags.invoices || !orderId) notFound();
  // a company's invoice must go over Peppol: with that switched off there is none to ask for (#311)
  const kind = text(form, "kind") === "company" ? "company" : "private";
  if (kind === "company" && !flags.companyInvoices) notFound();
  const locale = cartLocale(text(form, "locale"));
  const statusToken = statusTokenOf(form.get("t"));
  const values: InvoiceValues = {
    kind,
    name: text(form, "name"),
    street: text(form, "street"),
    postalCode: text(form, "postalCode"),
    city: text(form, "city"),
    country: text(form, "country"),
    vatNumber: text(form, "vatNumber"),
  };
  const { actor, token } = await cartActor();
  try {
    await requestInvoice(
      {
        orderId,
        cartToken: token,
        ...(statusToken ? { statusToken } : {}),
        buyer: values,
      },
      actor,
      { origin: await requestOrigin() },
    );
  } catch (error) {
    if (!isDomainError(error)) throw error;
    if (error.code === "invoicing.buyer_invalid") {
      return { values, errors: invoiceErrors(error.fields, kind), failure: null };
    }
    return { values, errors: {}, failure: invoiceFailureOf(error.code) };
  }
  // back to the same page: without this the browser only jumps to the heading and keeps the old page
  revalidatePath(`/${locale}/orders/${orderId}`);
  redirect(`/${locale}/orders/${orderId}${statusToken ? `?t=${statusToken}` : ""}#order-invoice`);
}
