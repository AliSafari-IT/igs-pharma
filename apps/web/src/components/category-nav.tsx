import type { ContentLocale } from "@igs/module-catalog";
import type { StorefrontCategoryNode } from "@igs/module-storefront";
import { Container } from "@igs/ui";
import { getTranslations } from "next-intl/server";

import { categoryBar } from "../lib/category-path";

interface Props {
  readonly locale: ContentLocale;
  readonly tree: readonly StorefrontCategoryNode[];
  readonly activeSlug?: string | undefined;
}

/**
 * A top-level link: small capitals with wide tracking, an underline bar for the category the page
 * is in. The current one is also bold and carries `aria-current`, so the mark is never the bar alone.
 */
const topLink = (current: boolean, inBranch: boolean) =>
  `inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap border-b-2 px-3 text-xs uppercase tracking-[0.12em] no-underline sm:text-sm ${
    current || inBranch
      ? "border-[var(--color-primary)] font-bold text-[var(--color-primary)]"
      : "border-transparent font-semibold text-[var(--color-text)] hover:border-[var(--color-border-strong)]"
  }`;

/** A link of the second row (inside a branch): sentence case, a pill for the current one. */
const subLink = (current: boolean) =>
  `inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap rounded-full px-4 text-sm no-underline ${
    current
      ? "bg-[var(--color-primary)] font-semibold text-[var(--color-on-primary)]"
      : "text-[var(--color-text)] hover:bg-[var(--color-surface-2)]"
  }`;

/**
 * The category bar (igs-pharma#193, milestone 5.2; centred capitals in the editorial layout): the
 * top-level categories as one row, and inside a branch a second row with every level under it, so a
 * shopper can go deeper. One
 * `Categories` navigation at every width: on a phone the rows scroll sideways. Links only, no
 * script. The category the page shows carries `aria-current="page"`.
 */
export async function CategoryNav({ locale, tree, activeSlug }: Props) {
  if (tree.length === 0) return null;
  const t = await getTranslations({ locale, namespace: "storefront" });
  const { top, activeTopId, branch } = categoryBar(tree, activeSlug);
  // centred from 1024 px with auto margins on the first and last item, not justify-center: auto
  // margins shrink to 0 when the row overflows, so the start of a long row stays scrollable
  const row = "flex overflow-x-auto lg:[&>li:first-child]:ms-auto lg:[&>li:last-child]:me-auto";
  return (
    <nav
      aria-label={t("categoriesNav")}
      data-testid="category-bar"
      className="border-b border-[var(--color-border)] bg-[var(--color-bg)]"
    >
      <Container>
        <ul className={`${row} gap-1 lg:gap-4`}>
          {top.map((category) => (
            <li key={category.id} className="shrink-0">
              <a
                href={`/${locale}/c/${category.slug}`}
                aria-current={category.slug === activeSlug ? "page" : undefined}
                className={topLink(category.slug === activeSlug, category.id === activeTopId)}
              >
                {category.name}
              </a>
            </li>
          ))}
        </ul>
        {branch.length > 0 ? (
          <ul
            className={`${row} gap-1 border-t border-[var(--color-border)] py-1`}
            aria-label={t("subcategoriesNav")}
          >
            {branch.map((category) => (
              <li key={category.id} className="shrink-0">
                <a
                  href={`/${locale}/c/${category.slug}`}
                  aria-current={category.slug === activeSlug ? "page" : undefined}
                  className={subLink(category.slug === activeSlug)}
                >
                  {category.name}
                </a>
              </li>
            ))}
          </ul>
        ) : null}
      </Container>
    </nav>
  );
}
