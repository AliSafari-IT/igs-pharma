import type { ContentLocale } from "@igs/module-catalog";
import { MAX_QUERY_LENGTH, MIN_QUERY_LENGTH } from "@igs/module-storefront";
import { getTranslations } from "next-intl/server";

interface Props {
  readonly locale: ContentLocale;
  readonly defaultValue?: string | undefined;
}

/**
 * The header search (igs-pharma#104, restyled for the editorial header): a plain GET form to
 * `/{locale}/search`, so it works without JavaScript. One rounded field with the magnifier as its
 * submit button. The button's name is the visually hidden "Search"; the field's label is visually
 * hidden too (the placeholder is not a label). The field refuses one character in the browser, and
 * the server says the same in words.
 */
export async function SearchForm({ locale, defaultValue }: Props) {
  const t = await getTranslations({ locale, namespace: "storefront" });
  return (
    // biome-ignore lint/a11y/useSemanticElements: <search> is not in React 19's JSX types yet; a form with role=search is the landmark
    <form
      role="search"
      method="get"
      action={`/${locale}/search`}
      className="relative flex w-full items-center md:max-w-sm"
    >
      <label htmlFor="site-search" className="sr-only">
        {t("searchLabel")}
      </label>
      <input
        id="site-search"
        name="q"
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        minLength={MIN_QUERY_LENGTH}
        maxLength={MAX_QUERY_LENGTH}
        defaultValue={defaultValue}
        placeholder={t("searchPlaceholder")}
        className="min-h-[48px] w-full rounded-full border border-[var(--color-border-strong)] bg-[var(--color-surface)] py-2 pl-4 pr-14 text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus-visible:bg-[var(--color-bg)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
      />
      <button
        type="submit"
        className="absolute right-0.5 inline-flex size-11 cursor-pointer items-center justify-center rounded-full text-[var(--color-primary)] hover:bg-[var(--color-surface-2)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5" />
        </svg>
        <span className="sr-only">{t("searchSubmit")}</span>
      </button>
    </form>
  );
}
