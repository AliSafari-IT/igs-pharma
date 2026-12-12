import { Breadcrumbs } from "@igs/ui";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { ArticleBody } from "../../../../components/help/article-body";
import { ArticleCard } from "../../../../components/help/article-card";
import { HelpContactCard, HelpNav, searchLabels } from "../../../../components/help/help-parts";
import { HelpSearch } from "../../../../components/help/help-search";
import { HelpArt } from "../../../../components/help/illustrations";
import { StorefrontFrame } from "../../../../components/storefront-frame";
import {
  anchorOf,
  articleBlocks,
  articleBySlug,
  articleText,
  fill,
  helpCopy,
  helpLocale,
  helpSearchDocs,
  readingMinutes,
  visibleArticles,
} from "../../../../help";
import { helpContext } from "../../../../server/help";
import { pharmacyIdentity } from "../../../../server/pharmacy";

interface Props {
  readonly params: Promise<{ locale: string; slug: string }>;
}

export async function generateMetadata({ params }: Props) {
  const { locale: raw, slug } = await params;
  const locale = helpLocale(raw);
  if (!locale) return {};
  const article = articleBySlug(slug, helpContext());
  if (!article) return {};
  const copy = helpCopy(locale);
  const words = copy.articles[article.slug];
  return { title: `${words.title} · ${copy.ui.title} · IGS-Pharma`, description: words.summary };
}

/**
 * One help article: its drawing, its steps and tips, what is on the page, the articles around it,
 * and the list of every article beside it. An article about a feature this shop has switched off
 * answers 404, like the feature's own pages.
 */
export default async function HelpArticlePage({ params }: Props) {
  const { locale: raw, slug } = await params;
  const locale = helpLocale(raw);
  if (!locale) notFound();
  const context = helpContext();
  const article = articleBySlug(slug, context);
  if (!article) notFound();

  const copy = helpCopy(locale);
  const { ui } = copy;
  const words = copy.articles[article.slug];
  const blocks = articleBlocks(words, context);
  const headings = blocks.filter((b) => b.type === "h");
  const minutes = readingMinutes(articleText(words, context));
  const articles = visibleArticles(context);
  const position = articles.findIndex((a) => a.slug === article.slug);
  const previous = position > 0 ? articles[position - 1] : undefined;
  const next = articles[position + 1];
  const related = article.related
    .map((s) => articles.find((a) => a.slug === s))
    .filter((a) => a !== undefined);
  const identity = await pharmacyIdentity();
  const t = await getTranslations({ locale, namespace: "storefront" });

  return (
    <StorefrontFrame locale={locale} path={`/help/${article.slug}`}>
      <div className="flex flex-col gap-6" data-testid="help-article">
        <Breadcrumbs
          label={t("breadcrumb")}
          items={[
            { label: t("home"), href: `/${locale}` },
            { label: ui.backToHelp, href: `/${locale}/help` },
            {
              label: copy.categories[article.category].title,
              href: `/${locale}/help#topic-${article.category}`,
            },
            { label: words.title },
          ]}
        />
        <div className="grid gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="order-2 flex flex-col gap-6 lg:order-1 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:self-start lg:overflow-auto lg:pr-1">
            <HelpSearch
              locale={locale}
              docs={helpSearchDocs(locale, context)}
              labels={searchLabels(copy)}
              size="compact"
            />
            <HelpNav locale={locale} copy={copy} articles={articles} current={article.slug} />
          </aside>

          <article className="hc-article order-1 flex min-w-0 flex-col gap-8 lg:order-2">
            <header className="hc-hero grid items-center gap-6 rounded-[var(--radius-xl)] border border-[var(--color-border)] p-6 shadow-[var(--shadow-card)] md:grid-cols-[1fr_220px] md:p-8">
              <div className="flex flex-col gap-3">
                <a
                  href={`/${locale}/help#topic-${article.category}`}
                  className="self-start rounded-full bg-[var(--color-primary-subtle)] px-3 py-1 text-xs font-semibold uppercase tracking-wide text-[var(--color-primary)] no-underline hover:bg-[var(--color-primary-muted)]"
                >
                  {copy.categories[article.category].title}
                </a>
                <h1 className="font-display text-3xl font-medium leading-tight md:text-4xl">
                  {words.title}
                </h1>
                <p className="text-lg text-[var(--color-text-muted)]">{words.summary}</p>
                <p className="text-sm text-[var(--color-text-muted)]">
                  {fill(ui.readingTime, { count: minutes })}
                </p>
              </div>
              <HelpArt name={article.illustration} className="mx-auto max-w-[220px]" />
            </header>

            {headings.length > 1 ? (
              <nav
                aria-label={ui.onThisPage}
                className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4"
              >
                <p className="mb-2 text-sm font-semibold">{ui.onThisPage}</p>
                <ul className="flex flex-wrap gap-2">
                  {headings.map((h) => (
                    <li key={h.text}>
                      <a
                        href={`#${anchorOf(h.text)}`}
                        className="inline-flex min-h-[36px] items-center rounded-full bg-[var(--color-bg)] px-3 text-sm text-[var(--color-primary)] no-underline hover:bg-[var(--color-primary-subtle)]"
                      >
                        {h.text}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            ) : null}

            <ArticleBody blocks={blocks} locale={locale} ui={ui} />

            {related.length > 0 ? (
              <section aria-labelledby="help-related">
                <h2 id="help-related" className="mb-3 font-display text-xl font-semibold">
                  {ui.related}
                </h2>
                <ul className="grid gap-3 md:grid-cols-2">
                  {related.map((r) => (
                    <li key={r.slug}>
                      <ArticleCard locale={locale} article={r} copy={copy} withArt />
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <nav
              aria-label={ui.documentsNav}
              className="grid gap-3 border-t border-[var(--color-border)] pt-6 sm:grid-cols-2"
            >
              {previous ? (
                <a
                  href={`/${locale}/help/${previous.slug}`}
                  rel="prev"
                  className="group flex flex-col rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4 text-[var(--color-text)] no-underline hover:border-[var(--color-primary)]"
                >
                  <span className="text-sm text-[var(--color-text-muted)]">← {ui.previous}</span>
                  <span className="font-semibold group-hover:text-[var(--color-primary)]">
                    {copy.articles[previous.slug].title}
                  </span>
                </a>
              ) : (
                <span />
              )}
              {next ? (
                <a
                  href={`/${locale}/help/${next.slug}`}
                  rel="next"
                  className="group flex flex-col rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4 text-right text-[var(--color-text)] no-underline hover:border-[var(--color-primary)]"
                >
                  <span className="text-sm text-[var(--color-text-muted)]">{ui.next} →</span>
                  <span className="font-semibold group-hover:text-[var(--color-primary)]">
                    {copy.articles[next.slug].title}
                  </span>
                </a>
              ) : null}
            </nav>

            <HelpContactCard copy={copy} identity={identity} />
          </article>
        </div>
      </div>
    </StorefrontFrame>
  );
}
