import type { ContentLocale } from "@igs/module-catalog";
import { listStorefrontProducts } from "@igs/module-storefront";
import type { StorefrontListing } from "@igs/module-storefront";
import { logger } from "@igs/observability/logger";
import { Alert, Container, EmptyState } from "@igs/ui";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { CategoryGrid } from "../../components/category-grid";
import { CategoryArt } from "../../components/category-icon";
import { HomeSkeleton } from "../../components/home-skeleton";
import { HowItWorks } from "../../components/how-it-works";
import { PharmacyPanel } from "../../components/pharmacy-panel";
import { ProductGrid } from "../../components/product-grid";
import { StorefrontFrame } from "../../components/storefront-frame";
import { topLevel } from "../../lib/category-path";
import { ensureKernelConfigured } from "../../server/kernel";
import { orderingShown } from "../../server/preview-mode";
import { STOREFRONT_ACTOR, categoryTree, localeOf } from "../../server/storefront";

/** How many products the home page shows. */
const FEATURED = 8;

/** The art in the hero's collage: four of the category drawings, decorative. */
const HERO_ART = ["vitamins", "skin-care", "pain-fever", "baby"] as const;

/** A band's heading: a centred small-capitals kicker line under a display heading. */
const BAND_HEADING = "font-display text-3xl font-medium tracking-tight md:text-4xl";

/**
 * The storefront home (igs-pharma#62, #104, #112; the editorial layout): full-width bands, like a
 * department store's front page. A navy hero with the name and the tagline and two ways in (the
 * categories, the pharmacy); the categories as large tiles on white; the latest products; then the
 * pharmacy and "How it works" (while the cart is on, milestone 5.2). The copy is factual: no claims
 * about quality or health, no promotions (medicine advertising rules).
 *
 * Loading (design-system §10.8): the only status decision, the locale check, runs before anything
 * streams. The frame, the hero and the pharmacy band render at once; the categories and the latest
 * products stream behind `<Suspense>` with `HomeSkeleton` in their place.
 */
export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = localeOf((await params).locale);
  if (!locale) notFound();
  const t = await getTranslations({ locale, namespace: "storefront" });
  const common = await getTranslations({ locale, namespace: "common" });
  // the "how it works" ordering steps: not in a guest preview (#264)
  const ordering = await orderingShown();

  return (
    <StorefrontFrame locale={locale} path="" bleed>
      <section
        data-testid="home-hero"
        aria-labelledby="home-title"
        className="bg-[var(--color-primary)] text-[var(--color-on-primary)] [--color-focus:var(--color-on-primary)]"
      >
        <Container className="grid items-center gap-10 py-14 md:py-20 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] sm:text-sm">
              {t("country")}
            </p>
            <h1
              id="home-title"
              className="mt-3 font-display text-5xl font-medium tracking-tight md:text-7xl"
            >
              IGS-Pharma
            </h1>
            <p className="mt-4 max-w-prose text-lg md:text-xl">{t("tagline")}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a
                href="#home-shop"
                className="inline-flex min-h-[48px] items-center rounded-full bg-[var(--color-bg)] px-6 font-semibold text-[var(--color-primary)] no-underline hover:bg-[var(--color-surface)]"
              >
                {t("categoriesHeading")}
              </a>
              <a
                href="#home-pharmacy"
                className="inline-flex min-h-[48px] items-center rounded-full border-2 border-[var(--color-on-primary)] px-6 font-semibold text-[var(--color-on-primary)] no-underline hover:bg-[var(--color-primary-hover)]"
              >
                {t("findPharmacyHeading")}
              </a>
            </div>
          </div>
          {/* decorative: the drawings say nothing the text does not */}
          <ul aria-hidden="true" className="hidden grid-cols-2 gap-4 sm:grid">
            {HERO_ART.map((slug, index) => (
              <li
                key={slug}
                className={`flex aspect-square items-center justify-center rounded-[var(--radius-xl)] bg-[var(--color-bg)] ${
                  index % 2 === 1 ? "translate-y-6" : ""
                }`}
              >
                <CategoryArt slug={slug} testId="hero-art" className="h-1/2 w-auto" />
              </li>
            ))}
          </ul>
        </Container>
      </section>
      {/* the hero's "categories" link lands here: always rendered, also when the read fails */}
      <div id="home-shop" className="scroll-mt-4">
        <Suspense fallback={<HomeSkeleton label={common("loading")} />}>
          <HomeSections locale={locale} />
        </Suspense>
      </div>
      {/* outside the streamed sections: it reads no catalogue, so a failed read never hides it */}
      <section className="border-t border-[var(--color-border)] bg-[var(--color-bg)]">
        <Container
          className={`grid gap-8 py-12 md:py-16 ${ordering ? "lg:grid-cols-[2fr_3fr]" : ""}`}
        >
          <PharmacyPanel locale={locale} />
          {ordering ? <HowItWorks locale={locale} /> : null}
        </Container>
      </section>
    </StorefrontFrame>
  );
}

/**
 * The "unavailable" alert, or the categories and the latest products. Streams after the page's
 * status is sent, so it NEVER calls `notFound()` or `redirect()`: a failed read is the alert, with
 * status 200, as before.
 */
async function HomeSections({ locale }: { readonly locale: ContentLocale }) {
  const t = await getTranslations({ locale, namespace: "storefront" });

  let listing: StorefrontListing | null = null;
  let categories: ReturnType<typeof topLevel> = [];
  try {
    await ensureKernelConfigured();
    categories = topLevel(await categoryTree(locale));
    listing = await listStorefrontProducts(
      { locale, sort: "latest", pageSize: FEATURED },
      STOREFRONT_ACTOR,
    );
  } catch (error) {
    logger.error({ event: "storefront.home_failed", err: error }, "storefront.home_failed");
  }

  if (!listing) {
    return (
      <Container className="py-8">
        <Alert variant="error" title={t("unavailable")} />
      </Container>
    );
  }
  return (
    <>
      {categories.length > 0 ? (
        <section aria-labelledby="home-categories" className="bg-[var(--color-bg)] py-12 md:py-16">
          <Container>
            <h2 id="home-categories" className={`${BAND_HEADING} mb-8 text-center`}>
              {t("categoriesHeading")}
            </h2>
            <CategoryGrid locale={locale} categories={categories} />
          </Container>
        </section>
      ) : null}
      <section aria-labelledby="home-products" className="py-12 md:py-16">
        <Container>
          <h2 id="home-products" className={`${BAND_HEADING} mb-8 text-center`}>
            {t("latestHeading")}
          </h2>
          {listing.items.length === 0 ? (
            <EmptyState title={t("noProducts")} />
          ) : (
            <ProductGrid locale={locale} items={listing.items} />
          )}
        </Container>
      </section>
    </>
  );
}
