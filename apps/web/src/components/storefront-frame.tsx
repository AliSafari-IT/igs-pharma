import { getFeatureFlags } from "@igs/config";
import { PROMO_LOCALES, type PromoLocale } from "@igs/config";
import { locales } from "@igs/i18n";
import type { StorefrontCategoryNode } from "@igs/module-storefront";
import { logger } from "@igs/observability/logger";
import { Container, THEME_COOKIE, ThemeToggle, themeFromCookie } from "@igs/ui";
import { getTranslations } from "next-intl/server";
import { cookies, headers } from "next/headers";
import type { ReactNode } from "react";

import type { ContentLocale } from "@igs/module-catalog";
import { EARLY_ACCESS_HEADER, GATE_HEADER } from "../early-access";
import { hasCustomerSessionCookie } from "../lib/account-area";
import { promoAllowedOnPath, promoHref } from "../lib/promo-area";
import { PREVIEW_HEADER } from "../preview";
import { cartItemCount } from "../server/cart";
import { livePromo } from "../server/promo";
import { categoryTree } from "../server/storefront";
import { BrandIcon } from "./brand";
import { CategoryNav } from "./category-nav";
import { ON_DUTY_DISPLAY, ON_DUTY_TEL } from "./pharmacy-panel";
import { PromoModal } from "./promo-modal";
import { SearchForm } from "./search-form";
import { SiteFooter } from "./site-footer";

const LANGUAGE_NAMES: Record<string, string> = {
  nl: "Nederlands",
  fr: "Français",
  de: "Deutsch",
  en: "English",
};

/** A link on the charcoal top bar: light text, a raised hover, a 44 px target. */
const TOP_LINK =
  "min-h-[44px] items-center rounded-[var(--radius-md)] px-2 text-[var(--color-on-topbar)] no-underline hover:bg-[var(--color-topbar-raised)]";

/** A link in the white header: icon over or beside its label, a 44 px target. */
const HEAD_LINK =
  "min-h-[44px] items-center gap-1.5 rounded-[var(--radius-md)] px-2 text-sm font-medium text-[var(--color-text)] no-underline hover:bg-[var(--color-surface-2)]";

/** Line icons of the header (Lucide-like, 1.75 px stroke), decorative. */
const ICON = {
  pharmacy: "M12 21s-7-5.5-7-11a7 7 0 0 1 14 0c0 5.5-7 11-7 11zM12 7v6M9 10h6",
  account: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  cart: "M6 7h12l-1 13H7zM9 7a3 3 0 0 1 6 0",
} as const;

function HeadIcon({ d }: { readonly d: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

/** A tab of the phone tab bar: icon over label, the whole cell is the target. */
const TAB =
  "flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-xs font-medium text-[var(--color-text)] no-underline hover:bg-[var(--color-surface-2)]";

function TabIcon({ d }: { readonly d: string }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

/** The language menu: a native `<details>`, no script. */
function LanguageMenu({
  locale,
  path,
  t,
  tone = "topbar",
}: {
  readonly locale: string;
  readonly path: string;
  readonly t: Awaited<ReturnType<typeof getTranslations<"storefront">>>;
  readonly tone?: "topbar" | "light";
}) {
  return (
    <details className="relative" data-testid="language-menu">
      <summary
        className={`${tone === "topbar" ? TOP_LINK : HEAD_LINK} inline-flex cursor-pointer list-none gap-1 [&::-webkit-details-marker]:hidden`}
      >
        <span aria-hidden="true">{locale.toUpperCase()}</span>
        <span className="sr-only">
          {t("languageMenu", { current: LANGUAGE_NAMES[locale] ?? locale })}
        </span>
      </summary>
      <nav
        aria-label={t("language")}
        className="absolute right-0 z-20 mt-1 min-w-40 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] p-1 text-[var(--color-text)] shadow-[var(--shadow-pop)] [--color-focus:var(--color-primary)]"
      >
        <ul>
          {locales.map((code) => (
            <li key={code}>
              <a
                href={`/${code}${path}`}
                lang={code}
                hrefLang={code}
                aria-current={code === locale ? "true" : undefined}
                className={`flex min-h-[44px] items-center rounded-[var(--radius-sm)] px-3 text-[var(--color-text)] no-underline hover:bg-[var(--color-surface-2)] ${code === locale ? "font-semibold" : ""}`}
              >
                {LANGUAGE_NAMES[code]}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </details>
  );
}

/**
 * The frame of the pages a visitor reaches while the shop is closed (igs-pharma#199: the early-access
 * page and the sign-in pages, marked by the proxy): the logo, the language menu and the theme toggle,
 * and nothing of the shop (no search, categories, cart or footer links).
 */
async function GateFrame({
  locale,
  path,
  children,
}: {
  readonly locale: ContentLocale;
  readonly path: string;
  readonly children: ReactNode;
}) {
  const t = await getTranslations({ locale, namespace: "storefront" });
  const theme = themeFromCookie((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <div data-testid="gate-shell" className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-10 focus:rounded-[var(--radius-sm)] focus:bg-[var(--color-bg)] focus:px-3 focus:py-2"
      >
        {t("skipToContent")}
      </a>
      <header className="bg-[var(--color-topbar)] text-[var(--color-on-topbar)] [--color-focus:var(--color-topbar-accent)]">
        <Container className="flex items-center gap-3 py-2">
          <a
            href={`/${locale}/early-access`}
            className="inline-flex min-h-[44px] items-center gap-2 font-display text-xl font-medium text-[var(--color-on-topbar)] no-underline md:text-2xl"
          >
            <BrandIcon />
            IGS-Pharma
          </a>
          <div className="ml-auto flex items-center gap-1">
            <LanguageMenu locale={locale} path={path} t={t} />
            <ThemeToggle
              tone="topbar"
              initial={theme}
              labels={{ toDark: t("themeToDark"), toLight: t("themeToLight") }}
            />
          </div>
        </Container>
      </header>
      <div className="flex-1">
        <Container className="py-6 md:py-8">
          <main id="main" className="min-w-0">
            {children}
          </main>
        </Container>
      </div>
    </div>
  );
}

interface Props {
  readonly locale: ContentLocale;
  /** The page's path below the locale, with its query (`""`, `/c/slug?page=2`), for the language links. */
  readonly path: string;
  /** The search text to keep in the header field (search page only). */
  readonly query?: string | undefined;
  /** The category being browsed, if any. */
  readonly activeSlug?: string | undefined;
  /**
   * The page lays out its own full-width bands (the home): `<main>` gets no column or padding, and
   * the page puts each band's content in its own `Container`.
   */
  readonly bleed?: boolean | undefined;
  readonly children: ReactNode;
}

/**
 * The shared shell of the storefront pages (igs-pharma#62, restyled in #193 for the OS look and
 * again in the editorial layout): the preview banner, a thin charcoal strip with the on-duty
 * pharmacy line, the white header (search, the centred wordmark, Our pharmacy, Account, Cart with its
 * count, the language menu, the theme toggle), the centred category menu, the page, the footer, and
 * on phones a tab bar (Shop, Search, Cart, Account). The banner shows only on a request the proxy marked as a verified
 * preview. The account links show only while customer accounts are switched on (igs-pharma#115,
 * D-044), the cart links only while the cart is (igs-pharma#116). No script beyond the theme toggle:
 * the language menu is a native `<details>`.
 */
export async function StorefrontFrame({
  locale,
  path,
  activeSlug,
  query,
  bleed = false,
  children,
}: Props) {
  const requestHeaders = await headers();
  if (requestHeaders.get(GATE_HEADER) === "closed") {
    return (
      <GateFrame locale={locale} path={path}>
        {children}
      </GateFrame>
    );
  }
  const t = await getTranslations({ locale, namespace: "storefront" });
  const early = requestHeaders.get(EARLY_ACCESS_HEADER) === "1";
  const theme = themeFromCookie((await cookies()).get(THEME_COOKIE)?.value);
  const signedIn = hasCustomerSessionCookie(requestHeaders.get("cookie"));
  // a guest preview (#264) browses only: no cart
  const guest = requestHeaders.get(PREVIEW_HEADER) === "1";
  const { customerAccounts, cart: cartSwitchedOn } = getFeatureFlags();
  const cart = cartSwitchedOn && !guest;
  const itemCount = cart ? await cartItemCount(locale) : null;
  const tAccount = customerAccounts
    ? await getTranslations({ locale, namespace: "account" })
    : null;

  let tree: readonly StorefrontCategoryNode[] = [];
  try {
    tree = await categoryTree(locale);
  } catch (error) {
    // the shell still renders: the page itself shows the "unavailable" notice if it cannot read either
    logger.error(
      { event: "storefront.categories_failed", err: error },
      "storefront.categories_failed",
    );
  }

  // the "What's new" promo (#268): only on an open shop (no early-access, preview or gate frame),
  // never on the cart, checkout, orders or account pages
  const promo =
    !early && !guest && promoAllowedOnPath(path) && PROMO_LOCALES.includes(locale as PromoLocale)
      ? await livePromo(locale as PromoLocale)
      : null;
  const tPromo = promo ? await getTranslations({ locale, namespace: "promo" }) : null;

  // pb-16: room under the footer for the phone tab bar
  return (
    <div data-testid="shell" className="flex min-h-screen flex-col pb-16 md:pb-0">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-10 focus:rounded-[var(--radius-sm)] focus:bg-[var(--color-bg)] focus:px-3 focus:py-2"
      >
        {t("skipToContent")}
      </a>
      {guest ? (
        <div
          role="note"
          data-testid="preview-banner"
          className="bg-[var(--color-accent)] px-4 py-2 text-center text-sm font-semibold text-[var(--color-text)]"
        >
          {t("previewBanner")}
        </div>
      ) : null}
      {early ? (
        <div
          role="note"
          data-testid="early-access-banner"
          className="bg-[var(--color-accent)] px-4 py-2 text-center text-sm font-semibold text-[var(--color-text)]"
        >
          {t("earlyAccessBanner")} ·{" "}
          <a href={`/${locale}/early-access`} className="underline underline-offset-2">
            {t("earlyAccessDetails")}
          </a>
        </div>
      ) : null}
      {/*
        the white header, after a classic department-store layout: the search on the left, the
        wordmark centred, the shopper's links on the right; on a phone the wordmark and the links
        share a row and the search takes its own
      */}
      <header className="border-b border-[var(--color-border)] bg-[var(--color-bg)]">
        {/* the thin charcoal strip (editorial header): who to call when the pharmacy is closed */}
        <div
          data-testid="info-strip"
          className="bg-[var(--color-topbar)] text-[var(--color-on-topbar)] [--color-focus:var(--color-topbar-accent)]"
        >
          <Container className="flex flex-wrap items-center justify-center gap-x-2 text-center text-xs tracking-wide sm:text-sm">
            <span>{t("onDutyHeading")}</span>
            <span aria-hidden="true">·</span>
            <span>
              {t("onDutyPharmacy")}{" "}
              <a
                href={`tel:${ON_DUTY_TEL}`}
                className="inline-flex min-h-[44px] items-center font-semibold text-[var(--color-on-topbar)] underline underline-offset-2"
              >
                {ON_DUTY_DISPLAY}
              </a>
            </span>
          </Container>
        </div>
        <Container className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 py-3 md:grid-cols-[1fr_auto_1fr] md:py-4">
          <div className="col-span-2 row-start-2 md:col-span-1 md:row-start-1">
            <SearchForm locale={locale} defaultValue={query} />
          </div>
          <a
            href={`/${locale}`}
            className="row-start-1 inline-flex min-h-[44px] items-center gap-2 justify-self-start font-display text-2xl font-medium tracking-tight text-[var(--color-primary)] no-underline md:col-start-2 md:justify-self-center md:text-3xl"
          >
            <BrandIcon size={40} />
            IGS-Pharma
          </a>
          <div className="row-start-1 flex items-center justify-end gap-1 md:col-start-3">
            {/* the pharmacy behind the shop (#112): the footer's identity block, on every page */}
            <a
              href="#footer-about"
              data-testid="header-pharmacy-link"
              className={`${HEAD_LINK} hidden lg:inline-flex`}
            >
              <HeadIcon d={ICON.pharmacy} />
              {t("headerPharmacyLink")}
            </a>
            {tAccount ? (
              <a
                href={`/${locale}/account${signedIn ? "" : "/sign-in"}`}
                data-testid="header-account-link"
                className={`${HEAD_LINK} hidden md:inline-flex`}
              >
                <HeadIcon d={ICON.account} />
                {tAccount(signedIn ? "headerAccount" : "headerSignIn")}
              </a>
            ) : null}
            {cart ? (
              <a
                href={`/${locale}/cart`}
                data-testid="header-cart-link"
                className="hidden min-h-[44px] items-center gap-2 rounded-full bg-[var(--color-primary)] px-4 text-sm font-semibold text-[var(--color-on-primary)] no-underline hover:bg-[var(--color-primary-hover)] sm:inline-flex"
              >
                <HeadIcon d={ICON.cart} />
                {t("headerCart")}
                {itemCount !== null && itemCount > 0 ? (
                  <span
                    data-testid="header-cart-count"
                    className="inline-flex min-w-6 items-center justify-center rounded-full bg-[var(--color-on-primary)] px-1.5 text-xs font-bold text-[var(--color-primary)]"
                  >
                    <span aria-hidden="true">{itemCount}</span>
                    <span className="sr-only">{t("cartCount", { count: itemCount })}</span>
                  </span>
                ) : null}
              </a>
            ) : null}
            <LanguageMenu locale={locale} path={path} t={t} tone="light" />
            <ThemeToggle
              initial={theme}
              labels={{ toDark: t("themeToDark"), toLight: t("themeToLight") }}
            />
          </div>
        </Container>
      </header>
      <CategoryNav locale={locale} tree={tree} activeSlug={activeSlug} />
      <div className="flex-1">
        {bleed ? (
          <main id="main" className="min-w-0">
            {children}
          </main>
        ) : (
          <Container className="py-6 md:py-8">
            <main id="main" className="min-w-0">
              {children}
            </main>
          </Container>
        )}
      </div>
      <SiteFooter locale={locale} />
      {/* phones (igs-pharma#193): the four places a shopper goes most, always in reach */}
      <nav
        aria-label={t("tabBar")}
        data-testid="tab-bar"
        className="fixed inset-x-0 bottom-0 z-10 border-t border-[var(--color-border)] bg-[var(--color-bg)] md:hidden"
      >
        <ul className="grid auto-cols-fr grid-flow-col">
          <li>
            <a href={`/${locale}`} className={TAB}>
              <TabIcon d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />
              {t("tabShop")}
            </a>
          </li>
          <li>
            <a href={`/${locale}/search`} className={TAB}>
              <TabIcon d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5" />
              {t("tabSearch")}
            </a>
          </li>
          {cart ? (
            <li>
              <a href={`/${locale}/cart`} className={`${TAB} relative`} data-testid="tab-cart">
                <TabIcon d="M3 4h2l2.4 11.2a1 1 0 0 0 1 .8h8.9a1 1 0 0 0 1-.8L20 8H6M9 20h.01M17 20h.01" />
                {t("tabCart")}
                {itemCount !== null && itemCount > 0 ? (
                  <span
                    data-testid="tab-cart-count"
                    className="absolute right-[calc(50%-1.5rem)] top-1 inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--color-primary)] px-1 text-xs font-semibold text-[var(--color-on-primary)]"
                  >
                    <span aria-hidden="true">{itemCount}</span>
                    <span className="sr-only">{t("cartCount", { count: itemCount })}</span>
                  </span>
                ) : null}
              </a>
            </li>
          ) : null}
          {tAccount ? (
            <li>
              <a href={`/${locale}/account${signedIn ? "" : "/sign-in"}`} className={TAB}>
                <TabIcon d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0" />
                {tAccount(signedIn ? "headerAccount" : "headerSignIn")}
              </a>
            </li>
          ) : null}
        </ul>
      </nav>
      {promo && tPromo ? (
        <PromoModal
          promo={{
            version: promo.version,
            title: promo.title,
            text: promo.text,
            button: promo.button && {
              label: promo.button.label,
              href: promoHref(promo.button.href, locale, locales),
            },
            videoSrc: promo.videoSrc,
          }}
          locale={locale}
          labels={{
            close: tPromo("close"),
            soundOn: tPromo("soundOn"),
            soundOff: tPromo("soundOff"),
          }}
        />
      ) : null}
    </div>
  );
}
