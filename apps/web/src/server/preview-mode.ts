import { getFeatureFlags } from "@igs/config";
import { headers } from "next/headers";

import { PREVIEW_HEADER } from "../preview";

/** Whether this request is the preview before the shop opens: the proxy sets the header. */
export async function inGuestPreview(): Promise<boolean> {
  return (await headers()).get(PREVIEW_HEADER) === "1";
}

/**
 * Whether the page offers "Add to cart": the cart is switched on. The preview before launch offers it
 * too; only placing the order is refused there (the checkout action), as payments are not active yet.
 */
export async function orderingShown(): Promise<boolean> {
  return getFeatureFlags().cart;
}
