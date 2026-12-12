import type { HelpArticle, HelpCopy } from "../../help/model";
import { HelpArt } from "./illustrations";

/** An article in a list: its topic, title and one line, optionally with its drawing. */
export function ArticleCard({
  locale,
  article,
  copy,
  text,
  withArt = false,
}: {
  readonly locale: string;
  readonly article: HelpArticle;
  readonly copy: HelpCopy;
  /** The line under the title; the article's summary when left out. */
  readonly text?: string;
  readonly withArt?: boolean;
}) {
  const words = copy.articles[article.slug];
  return (
    <a
      href={`/${locale}/help/${article.slug}`}
      className="hc-card group flex h-full items-start gap-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4 text-[var(--color-text)] no-underline shadow-[var(--shadow-card)] transition hover:-translate-y-0.5 hover:border-[var(--color-primary)] hover:shadow-[var(--shadow-pop)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
    >
      {withArt ? (
        <span className="w-20 shrink-0 rounded-[var(--radius-md)] bg-[var(--color-surface)]">
          <HelpArt name={article.illustration} />
        </span>
      ) : null}
      <span className="flex flex-col gap-1">
        <span className="text-xs font-semibold uppercase tracking-wide text-[var(--color-primary)]">
          {copy.categories[article.category].title}
        </span>
        <span className="font-semibold group-hover:text-[var(--color-primary)]">{words.title}</span>
        <span className="text-sm text-[var(--color-text-muted)]">{text ?? words.summary}</span>
      </span>
    </a>
  );
}
