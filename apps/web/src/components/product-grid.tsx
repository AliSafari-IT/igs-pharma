import type { ContentLocale } from "@igs/module-catalog";
import type { StorefrontListItem } from "@igs/module-storefront";
import { ProductCard } from "./product-card";

interface Props {
  readonly locale: ContentLocale;
  readonly items: readonly StorefrontListItem[];
}

/** The product cards in a grid: two columns on a phone, three from 768 px, four from 1280. */
export function ProductGrid({ locale, items }: Props) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 xl:grid-cols-4">
      {items.map((item) => (
        <ProductCard key={item.id} locale={locale} item={item} />
      ))}
    </ul>
  );
}
