import type { ContentLocale } from "@igs/module-catalog";
import type {
  AvailabilityStatus,
  StorefrontListItem,
  StorefrontPriceView,
} from "@igs/module-storefront";
import { Badge, Link, Price } from "@igs/ui";
import { getTranslations } from "next-intl/server";

import { INTL_LOCALE } from "../server/storefront";
import { ProductIllustration } from "./product-illustration";

/** `600` → "6 %" (nl) or "6 %" (fr), by `Intl`, never by hand. */
export const formatRate = (rateBp: number, locale: ContentLocale): string =>
  new Intl.NumberFormat(INTL_LOCALE[locale], {
    style: "percent",
    maximumFractionDigits: 1,
  }).format(rateBp / 10_000);

/** The price including VAT with its "incl. 6 % VAT" label. */
export async function PriceLine({
  locale,
  price,
}: { readonly locale: ContentLocale; readonly price: StorefrontPriceView }) {
  const t = await getTranslations({ locale, namespace: "storefront" });
  return (
    <Price
      cents={price.amountCents}
      locale={INTL_LOCALE[locale]}
      vatLabel={t("vatIncluded", { rate: formatRate(price.vatRateBp, locale) })}
    />
  );
}

const STATUS_VARIANT = { available: "success", low: "amber", out: "neutral" } as const;

/** Available, few left, or out of stock; never how many. The words carry the meaning, not the colour. */
export async function StockBadge({
  locale,
  status,
}: { readonly locale: ContentLocale; readonly status: AvailabilityStatus }) {
  const t = await getTranslations({ locale, namespace: "storefront" });
  const label = { available: t("inStock"), low: t("lowStock"), out: t("outOfStock") }[status];
  return <Badge variant={STATUS_VARIANT[status]}>{label}</Badge>;
}

interface CardProps {
  readonly locale: ContentLocale;
  readonly item: StorefrontListItem;
}

/**
 * One product in a list (the editorial layout): a white card with the picture area flush at the top,
 * then brand, name (the link, stretched over the whole card), short description, price and
 * availability. The card lifts a little on hover; the link keeps its own focus ring.
 */
export async function ProductCard({ locale, item }: CardProps) {
  return (
    <li>
      <article className="group relative flex h-full flex-col overflow-hidden rounded-[var(--radius-lg)] bg-[var(--color-bg)] shadow-[var(--shadow-card)] transition-shadow duration-200 ease-out hover:shadow-[var(--shadow-pop)] motion-reduce:transition-none">
        <ProductIllustration slug={item.topCategory?.slug} flush />
        <div className="flex flex-1 flex-col gap-1.5 p-4">
          {item.brandName ? (
            <p className="text-xs font-semibold uppercase tracking-[0.12em] break-words text-[var(--color-text-muted)]">
              {item.brandName}
            </p>
          ) : null}
          <h3
            lang={item.contentLocale}
            className="text-base font-semibold leading-snug break-words hyphens-auto"
          >
            <Link
              href={`/${locale}/p/${item.cnk}`}
              className="text-[var(--color-text)] no-underline after:absolute after:inset-0 group-hover:underline"
            >
              {item.name}
            </Link>
          </h3>
          {item.shortDescription ? (
            <p
              lang={item.contentLocale}
              className="text-sm break-words hyphens-auto text-[var(--color-text-muted)]"
            >
              {item.shortDescription}
            </p>
          ) : null}
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
            <PriceLine locale={locale} price={item.price} />
            <StockBadge locale={locale} status={item.status} />
          </div>
        </div>
      </article>
    </li>
  );
}
