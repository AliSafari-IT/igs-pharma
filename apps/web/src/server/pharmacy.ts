import { PHARMACY_IDENTITY, type PharmacyIdentity } from "@igs/config";
import { getPublicPharmacyIdentity } from "@igs/module-pharmacy";
import { logger } from "@igs/observability/logger";

import { ensureKernelConfigured } from "./kernel";
import { STOREFRONT_ACTOR } from "./storefront";

/**
 * The pharmacy's public details as the storefront shows them (igs-pharma#259): what the owner saved
 * on the back-office's "Pharmacy details" page, read at most once a minute per process (the footer,
 * the panel, the checkout, the app API and the launch gate all ask here, so they always agree).
 *
 * Fails CLOSED: when the database cannot be read it keeps the last details it read, and without any
 * it shows the code's stand-ins (`PHARMACY_IDENTITY`), which are a placeholder, so the launch check
 * keeps the shop closed. A failed read is retried after a few seconds, never on every request.
 * A change the owner saves shows within about a minute.
 */
const FRESH_MS = 60_000;
const RETRY_MS = 5_000;

let cached: { readonly identity: PharmacyIdentity; readonly until: number } | undefined;
let loading: Promise<PharmacyIdentity> | undefined;

async function load(): Promise<PharmacyIdentity> {
  try {
    await ensureKernelConfigured();
    const identity = await getPublicPharmacyIdentity({}, STOREFRONT_ACTOR);
    cached = { identity, until: Date.now() + FRESH_MS };
    return identity;
  } catch (error) {
    logger.error(
      { event: "storefront.pharmacy_details_unavailable", err: error },
      "the pharmacy details could not be read; showing the last known ones (or the stand-ins)",
    );
    const identity = cached?.identity ?? PHARMACY_IDENTITY;
    cached = { identity, until: Date.now() + RETRY_MS };
    return identity;
  }
}

/**
 * The details to show. Once read, callers never wait: a copy older than a minute is returned as it is
 * while a fresh read runs in the background. Only the very first read is awaited, and `maxWaitMs`
 * bounds even that (the proxy, which runs on every request, health checks included, never waits
 * long on a slow database): past it, the stand-ins are returned, which keep the shop closed.
 */
export async function pharmacyIdentity(
  options: { readonly maxWaitMs?: number } = {},
): Promise<PharmacyIdentity> {
  if (cached && Date.now() < cached.until) return cached.identity;
  loading ??= load().finally(() => {
    loading = undefined;
  });
  if (cached) return cached.identity;
  if (options.maxWaitMs === undefined) return loading;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const fallback = new Promise<PharmacyIdentity>((resolve) => {
    timer = setTimeout(() => resolve(cached?.identity ?? PHARMACY_IDENTITY), options.maxWaitMs);
  });
  try {
    return await Promise.race([loading, fallback]);
  } finally {
    clearTimeout(timer);
  }
}

/** Test seam: forget what was read. */
export function resetPharmacyIdentityCache(): void {
  cached = undefined;
  loading = undefined;
}
