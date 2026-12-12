import type { PharmacyIdentity } from "@igs/config";

import {
  HELP_CATEGORIES,
  type HelpArticle,
  type HelpArticleSlug,
  type HelpCopy,
} from "../../help/model";
import type { HelpSearchLabels } from "./help-search";
import { HelpArt } from "./illustrations";

export function searchLabels(copy: HelpCopy): HelpSearchLabels {
  const { ui } = copy;
  return {
    label: ui.searchLabel,
    placeholder: ui.searchPlaceholder,
    submit: ui.searchSubmit,
    shortcut: ui.searchShortcut,
    results: ui.searchResults,
    resultsOne: ui.searchResultsOne,
    none: ui.searchNone,
    noneHint: ui.searchNoneHint,
    suggestionsTitle: ui.searchSuggestions,
    clear: ui.searchClear,
    keyboardHint: ui.searchKeyboardHint,
    suggestions: ui.suggestions,
  };
}

/** The articles of each topic, in list order; topics without articles are left out. */
export function articlesByCategory(articles: readonly HelpArticle[]) {
  return HELP_CATEGORIES.map((category) => ({
    category,
    articles: articles.filter((a) => a.category === category),
  })).filter((group) => group.articles.length > 0);
}

/**
 * The list of every help article, grouped by topic: the Help Center's table of contents, beside
 * each article. The topic of the open article is open; the others fold (a native `<details>`).
 */
export function HelpNav({
  locale,
  copy,
  articles,
  current,
}: {
  readonly locale: string;
  readonly copy: HelpCopy;
  readonly articles: readonly HelpArticle[];
  readonly current?: HelpArticleSlug;
}) {
  const currentCategory = articles.find((a) => a.slug === current)?.category;
  return (
    <nav aria-label={copy.ui.documentsNav} data-testid="help-nav">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
        {copy.ui.contents}
      </p>
      <ul className="flex flex-col gap-1">
        {articlesByCategory(articles).map(({ category, articles: list }) => (
          <li key={category}>
            <details open={category === currentCategory || current === undefined} className="group">
              <summary className="flex min-h-[40px] cursor-pointer list-none items-center justify-between gap-2 rounded-[var(--radius-md)] px-2 text-sm font-semibold hover:bg-[var(--color-surface-2)] [&::-webkit-details-marker]:hidden">
                {copy.categories[category].title}
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  aria-hidden="true"
                  className="text-[var(--color-text-muted)] transition-transform group-open:rotate-90"
                >
                  <path d="M9 6l6 6-6 6" />
                </svg>
              </summary>
              <ul className="mb-2 ml-2 border-l border-[var(--color-border)] pl-2">
                {list.map((article) => {
                  const here = article.slug === current;
                  return (
                    <li key={article.slug}>
                      <a
                        href={`/${locale}/help/${article.slug}`}
                        aria-current={here ? "page" : undefined}
                        className={`flex min-h-[36px] items-center rounded-[var(--radius-sm)] px-2 text-sm no-underline hover:bg-[var(--color-surface-2)] ${
                          here
                            ? "bg-[var(--color-primary-subtle)] font-semibold text-[var(--color-primary)]"
                            : "text-[var(--color-text)]"
                        }`}
                      >
                        {copy.articles[article.slug].title}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </details>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * "Still have a question?": the pharmacy's phone and e-mail (left out while the details are still
 * stand-ins), and who to call when it is closed.
 */
export function HelpContactCard({
  copy,
  identity,
}: {
  readonly copy: HelpCopy;
  readonly identity: PharmacyIdentity;
}) {
  const { ui } = copy;
  const tel = identity.phone.replace(/[^\d+]/g, "");
  return (
    <section
      aria-labelledby="help-contact"
      data-testid="help-contact"
      className="hc-card grid items-center gap-6 overflow-hidden rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-bg)] p-6 shadow-[var(--shadow-card)] md:grid-cols-[1fr_200px]"
    >
      <div>
        <h2 id="help-contact" className="font-display text-2xl font-semibold">
          {ui.stillNeedHelp}
        </h2>
        <p className="mt-1 text-[var(--color-text-muted)]">{ui.stillNeedHelpText}</p>
        {/* stand-in details are not a number to call or an address to write to */}
        {identity.isPlaceholder ? null : (
          <div className="mt-4 flex flex-wrap gap-3">
            <a
              href={`tel:${tel}`}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--color-primary)] px-5 font-semibold text-[var(--color-on-primary)] no-underline hover:bg-[var(--color-primary-hover)]"
            >
              {ui.callUs} · {identity.phone}
            </a>
            <a
              href={`mailto:${identity.email}`}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border-2 border-[var(--color-primary)] px-5 font-semibold text-[var(--color-primary)] no-underline hover:bg-[var(--color-primary-subtle)]"
            >
              {ui.mailUs}
            </a>
          </div>
        )}
        <p className="mt-4 text-sm">
          <span className="font-semibold">{ui.emergency}: </span>
          {ui.emergencyText}
        </p>
      </div>
      <HelpArt name="chat" className="mx-auto max-w-[200px]" />
    </section>
  );
}
