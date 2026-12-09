import { getFeatureFlags } from "@igs/config";
import { headers } from "next/headers";

import { PREVIEW_HEADER } from "../preview";

/** Whether this request is a guest preview (igs-pharma#264): the proxy sets the header, only after the cookie verified. */
export async function inGuestPreview(): Promise<boolean> {
  return (await headers()).get(PREVIEW_HEADER) === "1";
}

/** Whether the page offers ordering: the cart is switched on and this is not a guest preview. */
export async function orderingShown(): Promise<boolean> {
  return getFeatureFlags().cart && !(await inGuestPreview());
}
