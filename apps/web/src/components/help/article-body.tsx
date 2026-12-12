import type { HelpBlock, HelpTone, HelpUiCopy } from "../../help/model";
import { anchorOf } from "../../help/model";
import { HelpText } from "./help-text";

const TONE: Record<HelpTone, { readonly dot: string; readonly ring: string }> = {
  info: { dot: "bg-[var(--color-primary)]", ring: "ring-[var(--color-primary-muted)]" },
  progress: { dot: "bg-[var(--color-accent)]", ring: "ring-[var(--color-accent-subtle)]" },
  done: { dot: "bg-[var(--color-success)]", ring: "ring-[var(--color-success-subtle)]" },
  stop: { dot: "bg-[var(--color-error)]", ring: "ring-[var(--color-error-subtle)]" },
};

function Icon({ d }: { readonly d: string }) {
  return (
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
      className="mt-0.5 shrink-0"
    >
      <path d={d} />
    </svg>
  );
}

/** An article's blocks, already filtered for this shop. */
export function ArticleBody({
  blocks,
  locale,
  ui,
}: {
  readonly blocks: readonly HelpBlock[];
  readonly locale: string;
  readonly ui: HelpUiCopy;
}) {
  return (
    <div className="flex flex-col gap-5 text-base leading-relaxed">
      {blocks.map((block, index) => {
        const key = `${block.type}-${index}`;
        switch (block.type) {
          case "p":
            return (
              <p key={key} className="max-w-prose text-[var(--color-text)]">
                <HelpText text={block.text} locale={locale} />
              </p>
            );
          case "h":
            return (
              <h2
                key={key}
                id={anchorOf(block.text)}
                className="mt-3 font-display text-2xl font-semibold text-[var(--color-text)]"
              >
                {block.text}
              </h2>
            );
          case "steps":
            return (
              <ol key={key} className="flex max-w-prose flex-col gap-3" data-testid="help-steps">
                {block.items.map((item, i) => (
                  <li
                    key={item}
                    className="relative flex gap-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4 shadow-[var(--shadow-card)]"
                  >
                    <span
                      aria-hidden="true"
                      className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary)] font-bold text-[var(--color-on-primary)]"
                    >
                      {i + 1}
                    </span>
                    <span className="pt-1">
                      <span className="sr-only">{i + 1}. </span>
                      <HelpText text={item} locale={locale} />
                    </span>
                  </li>
                ))}
              </ol>
            );
          case "list":
            return (
              <ul key={key} className="flex max-w-prose flex-col gap-2">
                {block.items.map((item) => (
                  <li key={item} className="flex gap-3">
                    <span
                      aria-hidden="true"
                      className="mt-2.5 size-2 shrink-0 rounded-full bg-[var(--color-secondary)]"
                    />
                    <span>
                      <HelpText text={item} locale={locale} />
                    </span>
                  </li>
                ))}
              </ul>
            );
          case "tip":
            return (
              <aside
                key={key}
                aria-label={ui.tip}
                className="flex max-w-prose gap-3 rounded-[var(--radius-lg)] border-l-4 border-[var(--color-primary)] bg-[var(--color-primary-subtle)] p-4 text-[var(--color-text)]"
              >
                <span className="text-[var(--color-primary)]">
                  <Icon d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z" />
                </span>
                <p>
                  <span className="font-semibold">{ui.tip}: </span>
                  <HelpText text={block.text} locale={locale} />
                </p>
              </aside>
            );
          case "warn":
            return (
              <aside
                key={key}
                aria-label={ui.warn}
                className="flex max-w-prose gap-3 rounded-[var(--radius-lg)] border-l-4 border-[var(--color-accent)] bg-[var(--color-accent-subtle)] p-4 text-[var(--color-text)]"
              >
                <span className="text-[var(--color-warning-text)]">
                  <Icon d="M12 3l10 18H2zM12 10v5M12 18h.01" />
                </span>
                <p>
                  <span className="font-semibold">{ui.warn}: </span>
                  <HelpText text={block.text} locale={locale} />
                </p>
              </aside>
            );
          case "faq":
            return (
              <section key={key} aria-label={ui.faq} className="flex max-w-prose flex-col gap-2">
                {block.items.map((item) => (
                  <details
                    key={item.q}
                    className="group rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] open:shadow-[var(--shadow-card)]"
                  >
                    <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 font-semibold [&::-webkit-details-marker]:hidden">
                      {item.q}
                      <span
                        aria-hidden="true"
                        className="text-[var(--color-primary)] transition-transform group-open:rotate-45"
                      >
                        <Icon d="M12 5v14M5 12h14" />
                      </span>
                    </summary>
                    <p className="px-4 pb-4 text-[var(--color-text-muted)]">
                      <HelpText text={item.a} locale={locale} />
                    </p>
                  </details>
                ))}
              </section>
            );
          case "statuses":
            return (
              <ol key={key} className="relative flex max-w-prose flex-col gap-0">
                {block.items.map((item, i) => (
                  <li key={item.label} className="relative flex gap-4 pb-5 last:pb-0">
                    {i < block.items.length - 1 ? (
                      <span
                        aria-hidden="true"
                        className="absolute left-[9px] top-6 h-[calc(100%-12px)] w-0.5 bg-[var(--color-border)]"
                      />
                    ) : null}
                    <span
                      aria-hidden="true"
                      className={`relative mt-1 size-5 shrink-0 rounded-full ring-4 ${TONE[item.tone].dot} ${TONE[item.tone].ring}`}
                    />
                    <div>
                      <p className="font-semibold">{item.label}</p>
                      <p className="text-sm text-[var(--color-text-muted)]">
                        <HelpText text={item.text} locale={locale} />
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}
