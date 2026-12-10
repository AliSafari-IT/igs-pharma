import type { ContentLocale } from "@igs/module-catalog";
import type { StorefrontCategoryNode } from "@igs/module-storefront";
import { getTranslations } from "next-intl/server";

import { CategoryArt } from "./category-icon";

interface Props {
  readonly locale: ContentLocale;
  readonly categories: readonly StorefrontCategoryNode[];
}

/**
 * The top-level categories as large tiles (the editorial layout): the category's drawing on a soft
 * panel, then its name in small capitals and how many products, two to a row on a phone and four
 * from 1024 px. The drawing is decorative (`category-icon`, `aria-hidden`), so the link's name is
 * still the category name and its count.
 */
export async function CategoryGrid({ locale, categories }: Props) {
  const t = await getTranslations({ locale, namespace: "storefront" });
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 lg:grid-cols-4">
      {categories.map((category) => (
        <li key={category.id}>
          <a
            href={`/${locale}/c/${category.slug}`}
            className="group flex h-full flex-col items-center gap-3 rounded-[var(--radius-lg)] text-center no-underline"
          >
            <span className="flex aspect-[4/3] w-full items-center justify-center rounded-[var(--radius-lg)] bg-[var(--color-primary-subtle)] transition-colors duration-200 ease-out group-hover:bg-[var(--color-primary-muted)] motion-reduce:transition-none">
              <CategoryArt
                slug={category.slug}
                testId="category-icon"
                className="h-1/2 w-auto transition-transform duration-200 ease-out group-hover:scale-110 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
              />
            </span>
            <span className="text-sm font-bold uppercase tracking-[0.12em] text-[var(--color-text)] group-hover:underline group-hover:underline-offset-4">
              {category.name}
            </span>
            <span className="-mt-2 text-sm text-[var(--color-text-muted)]">
              {t("productCount", { count: category.productCount })}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
