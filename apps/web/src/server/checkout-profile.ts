import type { Actor } from "@igs/kernel";
import { getOwnAccount, getOwnDetails, streetLine } from "@igs/module-identity";
import { logger } from "@igs/observability/logger";

import type { CheckoutProfile } from "../lib/checkout-area";

/**
 * What the checkout form is filled in with (the account-details work, PR 2): for a signed-in
 * customer, the account's name and e-mail, the phone number of My details and the primary saved
 * address; `null` for a guest. Read through the identity queries, which act on the actor's own row
 * only. When they fail, the form opens empty rather than the checkout failing.
 */
export async function checkoutProfile(actor: Actor): Promise<CheckoutProfile | null> {
  if (actor.type !== "user") return null;
  try {
    const [account, details] = await Promise.all([
      getOwnAccount({}, actor),
      getOwnDetails({}, actor),
    ]);
    const primary = details.addresses.find((address) => address.isPrimary);
    return {
      name: account.name,
      email: account.email,
      phone: details.phone,
      address: primary
        ? { street: streetLine(primary), postalCode: primary.postalCode, city: primary.city }
        : null,
    };
  } catch (error) {
    logger.error(
      { event: "storefront.checkout_prefill_failed", err: error },
      "storefront.checkout_prefill_failed",
    );
    return null;
  }
}
