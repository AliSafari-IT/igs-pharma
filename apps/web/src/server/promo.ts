import type { PromoLocale, PublicPromo } from "@igs/config";
import { storefrontEnv } from "@igs/config/env";
import { getPublicPromo } from "@igs/module-promo";
import { logger } from "@igs/observability/logger";

import { ensureKernelConfigured } from "./kernel";
import { STOREFRONT_ACTOR } from "./storefront";

/**
 * The live "What's new" promo in one language (igs-pharma#268), read at most once every two minutes per
 * language and process: the answer is public and the owner is told a change reaches visitors within
 * five minutes. Fails CLOSED: when the database cannot be read the promo is simply not shown (never an
 * error page, never a stale promo past a failed read), and a failed read is retried after a few seconds.
 * The first read of a language is awaited for at most `WAIT_MS`: a slow database never slows a page.
 */
// PROMO_CACHE_SECONDS (default 120) lets the smoke run, which seeds a promo while other specs already
// loaded the pages, see a change within a second
const seconds = storefrontEnv.shape.PROMO_CACHE_SECONDS.safeParse(
  process.env["PROMO_CACHE_SECONDS"],
);
const FRESH_MS = seconds.success && seconds.data ? seconds.data * 1000 : 120_000;
const RETRY_MS = 5_000;
const WAIT_MS = 1_500;

const cache = new Map<
  PromoLocale,
  { readonly promo: PublicPromo | null; readonly until: number }
>();
const loading = new Map<PromoLocale, Promise<PublicPromo | null>>();

async function load(locale: PromoLocale): Promise<PublicPromo | null> {
  try {
    await ensureKernelConfigured();
    const promo = await getPublicPromo({ locale }, STOREFRONT_ACTOR);
    cache.set(locale, { promo, until: Date.now() + FRESH_MS });
    return promo;
  } catch (error) {
    logger.error(
      { event: "storefront.promo_unavailable", err: error },
      "the promo could not be read",
    );
    cache.set(locale, { promo: null, until: Date.now() + RETRY_MS });
    return null;
  }
}

export async function livePromo(locale: PromoLocale): Promise<PublicPromo | null> {
  const hit = cache.get(locale);
  if (hit && Date.now() < hit.until) return hit.promo;
  let pending = loading.get(locale);
  if (!pending) {
    pending = load(locale).finally(() => loading.delete(locale));
    loading.set(locale, pending);
  }
  // a copy past its time is shown as it is while a fresh read runs; only a first read is awaited
  if (hit) return hit.promo;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const giveUp = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), WAIT_MS);
  });
  try {
    return await Promise.race([pending, giveUp]);
  } finally {
    clearTimeout(timer);
  }
}

/** Test seam: forget what was read. */
export function resetPromoCache(): void {
  cache.clear();
  loading.clear();
}
