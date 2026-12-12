"use server";

import { isDomainError } from "@igs/kernel";
import { getOrder, settleSimulatedPayment } from "@igs/module-orders";
import { logger } from "@igs/observability/logger";
import { notFound, redirect } from "next/navigation";

import {
  type PayReturn,
  orderHref,
  statusTokenOf,
  testPaymentOutcomeOf,
  uuidOf,
} from "../../../../../lib/checkout-area";
import { cartActor, cartLocale } from "../../../../../server/cart";
import { simulatedPaymentsActive } from "../../../../../server/payments";

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/**
 * The shopper's choice on the test payment page: what the simulated "bank" answers. Only the order's
 * owner gets past `getOrder`, only while test payments are active (the preview), and only for an order
 * whose payment is simulated (the module checks that too). The answer is recorded like Mollie's would
 * be; the order page then shows where the order stands. `redirect` and `notFound` throw, so both are
 * called outside the try block.
 */
export async function settleTestPaymentAction(form: FormData): Promise<void> {
  const locale = cartLocale(text(form, "locale"));
  const orderId = uuidOf(form.get("orderId"));
  if (!orderId) notFound();
  const statusToken = statusTokenOf(form.get("t"));
  const outcome = testPaymentOutcomeOf(form.get("outcome"));
  if (!outcome || !(await simulatedPaymentsActive())) {
    redirect(orderHref(locale, orderId, statusToken));
  }

  let reason: PayReturn | undefined;
  let missing = false;
  try {
    const { actor, token } = await cartActor();
    const order = await getOrder(
      { cartToken: token, orderId, ...(statusToken ? { statusToken } : {}) },
      actor,
    );
    if (order.paymentProvider === "simulated") await settleSimulatedPayment(orderId, outcome);
  } catch (error) {
    const code = isDomainError(error) ? error.code : undefined;
    if (code === "orders.order_not_found") {
      missing = true;
    } else if (code === "orders.payment_amount_mismatch") {
      reason = "amountMismatch";
    } else {
      logger.error(
        { event: "storefront.test_payment_failed", code, err: code ? undefined : error },
        "storefront.test_payment_failed",
      );
      reason = "unavailable";
    }
  }
  if (missing) notFound();
  redirect(orderHref(locale, orderId, statusToken, reason));
}
