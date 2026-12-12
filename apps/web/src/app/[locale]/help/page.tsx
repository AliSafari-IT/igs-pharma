import { notFound } from "next/navigation";

import { ArticleCard } from "../../../components/help/article-card";
import {
  HelpContactCard,
  articlesByCategory,
  searchLabels,
} from "../../../components/help/help-parts";
import { HelpSearch } from "../../../components/help/help-search";
import { HelpArt } from "../../../components/help/illustrations";
import { StorefrontFrame } from "../../../components/storefront-frame";
import {
  HELP_CATEGORY_ILLUSTRATION,
  fill,
  helpCopy,
  helpLocale,
  helpSearchDocs,
  visibleArticles,
} from "../../../help";
import { buildIndex, searchHelp } from "../../../help/search";
import { helpContext } from "../../../server/help";
import { pharmacyIdentity } from "../../../server/pharmacy";

interface Props {
  readonly params: Promise<{ locale: string }>;
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: Props) {
  const locale = helpLocale((await params).locale);
  if (!locale) return {};
  const { ui } = helpCopy(locale);
  return { title: `${ui.title} · IGS-Pharma`, description: ui.metaDescription };
}

/**
 * The Help Center's home: a search that answers while typing (and, without JavaScript, on the
 * server through `?q=`), the popular questions, the topics, and the list of every article. Only the
 * articles about what this shop has switched on are shown (`helpContext`).
 */
export default async function HelpHome({ params, searchParams }: Props) {
  const locale = helpLocale((await params).locale);
  if (!locale) notFound();
  const raw = (await searchParams)["q"];
  const query = (Array.isArray(raw) ? raw[0] : raw)?.slice(0, 100).trim() ?? "";

  const context = helpContext();
  const copy = helpCopy(locale);
  const { ui } = copy;
  const articles = visibleArticles(context);
  const docs = helpSearchDocs(locale, context);
  const hits = query.length >= 2 ? searchHelp(buildIndex(docs), query, 20) : [];
  const groups = articlesByCategory(articles);
  const popular = articles.filter((a) => a.popular).slice(0, 6);
  const identity = await pharmacyIdentity();
  const path = query ? `/help?q=${encodeURIComponent(query)}` : "/help";

  return (
    <StorefrontFrame locale={locale} path={path}>
      <div className="flex flex-col gap-12" data-testid="help-home">
        {/* the hero: the question, the search, a drawing */}
        <section
          aria-labelledby="help-title"
          className="hc-hero grid items-center gap-6 rounded-[var(--radius-xl)] border border-[var(--color-border)] p-6 shadow-[var(--shadow-card)] md:grid-cols-[1fr_300px] md:p-10"
        >
          <div className="flex flex-col gap-4">
            <p className="text-sm font-semibold uppercase tracking-widest text-[var(--color-primary)]">
              {ui.heroKicker}
            </p>
            <h1
              id="help-title"
              className="font-display text-4xl font-medium leading-tight text-[var(--color-text)] md:text-5xl"
            >
              {ui.heroTitle}
            </h1>
            <p className="max-w-prose text-lg text-[var(--color-text-muted)]">{ui.heroIntro}</p>
            <div className="mt-2">
              <HelpSearch
                locale={locale}
                docs={docs}
                labels={searchLabels(copy)}
                initialQuery={query}
              />
            </div>
          </div>
          <HelpArt name="hero" className="mx-auto hidden max-w-[300px] md:block" />
        </section>

        {/* the server's answer to `?q=` (the form without JavaScript, or a shared link) */}
        {query ? (
          <section aria-labelledby="help-results" data-testid="help-results">
            <h2 id="help-results" className="mb-4 font-display text-2xl font-semibold">
              {hits.length === 0
                ? fill(ui.searchNone, { q: query })
                : fill(hits.length === 1 ? ui.searchResultsOne : ui.searchResults, {
                    count: hits.length,
                    q: query,
                  })}
            </h2>
            {hits.length === 0 ? (
              <p className="text-[var(--color-text-muted)]">{ui.searchNoneHint}</p>
            ) : (
              <ul className="grid gap-3 md:grid-cols-2">
                {hits.map((hit) => {
                  const article = articles.find((a) => a.slug === hit.slug);
                  return article ? (
                    <li key={hit.slug}>
                      <ArticleCard
                        locale={locale}
                        article={article}
                        copy={copy}
                        text={hit.snippet}
                      />
                    </li>
                  ) : null;
                })}
              </ul>
            )}
          </section>
        ) : null}

        {popular.length > 0 ? (
          <section aria-labelledby="help-popular">
            <h2 id="help-popular" className="mb-4 font-display text-2xl font-semibold">
              {ui.popularHeading}
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {popular.map((article) => (
                <li key={article.slug}>
                  <ArticleCard locale={locale} article={article} copy={copy} withArt />
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section aria-labelledby="help-topics">
          <h2 id="help-topics" className="mb-4 font-display text-2xl font-semibold">
            {ui.topicsHeading}
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {groups.map(({ category, articles: list }) => (
              <li key={category}>
                <a
                  href={`#topic-${category}`}
                  className="hc-card group flex h-full flex-col rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4 text-[var(--color-text)] no-underline shadow-[var(--shadow-card)] transition hover:-translate-y-1 hover:border-[var(--color-primary)] hover:shadow-[var(--shadow-pop)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
                >
                  <HelpArt name={HELP_CATEGORY_ILLUSTRATION[category]} className="mb-2" />
                  <span className="font-display text-xl font-semibold">
                    {copy.categories[category].title}
                  </span>
                  <span className="mt-1 flex-1 text-sm text-[var(--color-text-muted)]">
                    {copy.categories[category].blurb}
                  </span>
                  <span className="mt-3 text-sm font-semibold text-[var(--color-primary)]">
                    {list.length === 1
                      ? ui.articleCountOne
                      : fill(ui.articleCount, { count: list.length })}{" "}
                    <span
                      aria-hidden="true"
                      className="inline-block transition group-hover:translate-x-1"
                    >
                      →
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        {/* every article, by topic: the Help Center's table of contents */}
        <section aria-labelledby="help-all" data-testid="help-directory">
          <h2 id="help-all" className="mb-4 font-display text-2xl font-semibold">
            {ui.allArticlesHeading}
          </h2>
          <div className="columns-1 gap-6 md:columns-2 lg:columns-3">
            {groups.map(({ category, articles: list }) => (
              <section
                key={category}
                id={`topic-${category}`}
                aria-labelledby={`topic-${category}-title`}
                className="mb-6 break-inside-avoid scroll-mt-6 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-5"
              >
                <h3
                  id={`topic-${category}-title`}
                  className="flex items-center gap-3 font-display text-lg font-semibold"
                >
                  <span className="inline-block w-12 shrink-0">
                    <HelpArt name={HELP_CATEGORY_ILLUSTRATION[category]} />
                  </span>
                  {copy.categories[category].title}
                </h3>
                <ul className="mt-3 flex flex-col">
                  {list.map((article) => (
                    <li key={article.slug}>
                      <a
                        href={`/${locale}/help/${article.slug}`}
                        className="group flex min-h-[44px] items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2 text-[var(--color-text)] no-underline hover:bg-[var(--color-primary-subtle)] hover:text-[var(--color-primary)]"
                      >
                        {copy.articles[article.slug].title}
                        <span
                          aria-hidden="true"
                          className="text-[var(--color-text-muted)] transition group-hover:translate-x-1 group-hover:text-[var(--color-primary)]"
                        >
                          ›
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </section>

        <HelpContactCard copy={copy} identity={identity} />
      </div>
    </StorefrontFrame>
  );
}
