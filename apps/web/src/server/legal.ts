import type { ContentLocale } from "@igs/module-catalog";
import { getPublicLegalText } from "@igs/module-pharmacy";

import { ensureKernelConfigured } from "./kernel";
import { STOREFRONT_ACTOR } from "./storefront";

/**
 * The version of the terms the shop shows right now, to keep with what a customer accepts
 * (an order: igs-pharma#306; an account: igs-pharma#305). Always looked up here, never taken from the
 * browser. `null` while only the built-in draft exists. Throws when it cannot be read: "unknown" must
 * not be kept as "no version".
 */
export async function currentTermsVersion(locale: ContentLocale): Promise<number | null> {
  await ensureKernelConfigured();
  return (await getPublicLegalText({ document: "terms", locale }, STOREFRONT_ACTOR)).version;
}
