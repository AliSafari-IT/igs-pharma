import { customerAuthMode } from "@igs/auth";
import { getFeatureFlags } from "@igs/config";
import { logger } from "@igs/observability/logger";

import type { HelpContext } from "../help";

/**
 * What this shop has switched on, so the help describes only that. The sign-in mode is read only
 * while accounts are on (only the account articles depend on it), and a configuration that cannot be
 * read never takes the Help Center down: it then describes the default, password sign-in.
 */
export function helpContext(): HelpContext {
  const flags = getFeatureFlags();
  return {
    cart: flags.cart,
    accounts: flags.customerAccounts,
    homeDelivery: flags.homeDelivery,
    signIn: flags.customerAccounts ? signInMode() : "password",
  };
}

function signInMode(): HelpContext["signIn"] {
  try {
    return customerAuthMode() === "app-auth" ? "code" : "password";
  } catch (error) {
    logger.error(
      { event: "storefront.help_auth_mode_unavailable", err: error },
      "the customer sign-in mode could not be read; the help describes password sign-in",
    );
    return "password";
  }
}
