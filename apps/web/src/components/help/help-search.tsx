"use client";

import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

import { type HelpSearchDoc, buildIndex, highlightRanges, searchHelp } from "../../help/search";

export interface HelpSearchLabels {
  readonly label: string;
  readonly placeholder: string;
  readonly submit: string;
  readonly shortcut: string;
  readonly results: string;
  readonly resultsOne: string;
  readonly none: string;
  readonly noneHint: string;
  readonly suggestionsTitle: string;
  readonly clear: string;
  readonly keyboardHint: string;
  readonly suggestions: readonly string[];
}

interface Props {
  readonly locale: string;
  readonly docs: readonly HelpSearchDoc[];
  readonly labels: HelpSearchLabels;
  readonly initialQuery?: string;
  readonly size?: "hero" | "compact";
}

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));
}

/** `text` with the words that match `query` wrapped in <mark>. */
function Highlighted({ text, query }: { readonly text: string; readonly query: string }) {
  const ranges = highlightRanges(text, query);
  if (ranges.length === 0) return <>{text}</>;
  const parts: ReactNode[] = [];
  let last = 0;
  for (const [start, end] of ranges) {
    if (start > last) parts.push(text.slice(last, start));
    parts.push(
      <mark key={start} className="hc-mark">
        {text.slice(start, end)}
      </mark>,
    );
    last = end;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

/**
 * The Help Center's search box: results appear while typing, as a list of links under the field
 * (↓ moves into them, ↑ ↓ move between them, Esc comes back to the field, and `/` anywhere on the
 * page jumps here). Without JavaScript it is a plain GET form to the Help Center home, which ranks
 * the same way on the server.
 */
export function HelpSearch({ locale, docs, labels, initialQuery = "", size = "hero" }: Props) {
  const [query, setQuery] = useState(initialQuery);
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const keepClosed = useRef(false);
  const id = useId();

  const index = useMemo(() => buildIndex(docs), [docs]);
  const bySlug = useMemo(() => new Map(docs.map((d) => [d.slug, d])), [docs]);
  const hits = useMemo(() => searchHelp(index, query, 8), [index, query]);
  const typed = query.trim().length >= 2;

  // `/` focuses the search, unless the visitor is typing somewhere else
  useEffect(() => {
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      event.preventDefault();
      inputRef.current?.focus();
      setOpen(true);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // a click outside closes the panel
  useEffect(() => {
    function onPointer(event: PointerEvent) {
      if (!boxRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, []);

  const links = () =>
    Array.from(panelRef.current?.querySelectorAll<HTMLElement>("[data-help-hit]") ?? []);

  function onFieldKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      const first = links()[0];
      if (first) {
        event.preventDefault();
        setOpen(true);
        // a closed panel is `hidden` until React shows it again: focus once it is visible
        requestAnimationFrame(() => first.focus());
      }
    } else if (event.key === "Escape") {
      if (open) {
        event.preventDefault();
        setOpen(false);
      } else {
        setQuery("");
      }
    }
  }

  function onPanelKey(event: KeyboardEvent<HTMLDivElement>) {
    const all = links();
    const at = all.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      all[Math.min(at + 1, all.length - 1)]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (at === 0) inputRef.current?.focus();
      else all[at - 1]?.focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      // back to the field without its focus opening the panel again
      keepClosed.current = true;
      inputRef.current?.focus();
      keepClosed.current = false;
      setOpen(false);
    }
  }

  const status = !typed
    ? ""
    : hits.length === 0
      ? fill(labels.none, { q: query.trim() })
      : fill(hits.length === 1 ? labels.resultsOne : labels.results, {
          count: hits.length,
          q: query.trim(),
        });
  const hero = size === "hero";
  const showPanel = open && (typed || labels.suggestions.length > 0);

  return (
    <div
      ref={boxRef}
      className="relative w-full"
      data-testid="help-search"
      onBlur={(event) => {
        if (!boxRef.current?.contains(event.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      {/* biome-ignore lint/a11y/useSemanticElements: <search> is not in React 19's JSX types yet; a form with role=search is the landmark */}
      <form
        role="search"
        method="get"
        action={`/${locale}/help`}
        className="relative flex items-center"
        onSubmit={(event) => {
          if (!typed) event.preventDefault();
        }}
      >
        <label htmlFor={`${id}-input`} className="sr-only">
          {labels.label}
        </label>
        <svg
          width={hero ? 22 : 18}
          height={hero ? 22 : 18}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          aria-hidden="true"
          className={`pointer-events-none absolute text-[var(--color-primary)] ${hero ? "left-5" : "left-3"}`}
        >
          <path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5" />
        </svg>
        <input
          ref={inputRef}
          id={`${id}-input`}
          name="q"
          type="search"
          aria-describedby={`${id}-status`}
          autoComplete="off"
          enterKeyHint="search"
          maxLength={100}
          value={query}
          placeholder={labels.placeholder}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => {
            if (!keepClosed.current) setOpen(true);
          }}
          onKeyDown={onFieldKey}
          className={`w-full rounded-full border-2 border-[var(--color-border-strong)] bg-[var(--color-bg)] text-[var(--color-text)] shadow-[var(--shadow-card)] placeholder:text-[var(--color-text-muted)] focus-visible:border-[var(--color-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)] [&::-webkit-search-cancel-button]:hidden ${
            hero
              ? "min-h-[60px] pl-13 pr-28 text-lg lg:pr-36"
              : "min-h-[48px] pl-10 pr-12 text-base"
          }`}
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            className={`absolute inline-flex size-10 cursor-pointer items-center justify-center rounded-full text-[var(--color-text-muted)] hover:bg-[var(--color-surface-2)] ${hero ? "right-26" : "right-1"}`}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
            <span className="sr-only">{labels.clear}</span>
          </button>
        ) : hero ? (
          <kbd className="pointer-events-none absolute right-28 hidden rounded-[var(--radius-sm)] border border-[var(--color-border)] px-2 py-0.5 text-xs text-[var(--color-text-muted)] lg:inline-block">
            /
          </kbd>
        ) : null}
        {hero ? (
          <button
            type="submit"
            className="absolute right-2 inline-flex min-h-[46px] cursor-pointer items-center rounded-full bg-[var(--color-primary)] px-5 font-semibold text-[var(--color-on-primary)] hover:bg-[var(--color-primary-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
          >
            {labels.submit}
          </button>
        ) : (
          <button type="submit" className="sr-only">
            {labels.submit}
          </button>
        )}
      </form>
      {hero ? (
        <p className="mt-2 hidden text-center text-xs text-[var(--color-text-muted)] lg:block">
          {labels.shortcut}
        </p>
      ) : null}
      <output id={`${id}-status`} aria-live="polite" className="sr-only">
        {status}
      </output>
      <div
        ref={panelRef}
        onKeyDown={onPanelKey}
        data-testid="help-search-panel"
        className={`absolute inset-x-0 z-30 mt-2 overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] text-left shadow-[var(--shadow-pop)] ${showPanel ? "" : "hidden"}`}
      >
        {!typed ? (
          <div className="p-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
              {labels.suggestionsTitle}
            </p>
            <ul className="flex flex-wrap gap-2">
              {labels.suggestions.map((word) => (
                <li key={word}>
                  <button
                    type="button"
                    onClick={() => {
                      setQuery(word);
                      inputRef.current?.focus();
                    }}
                    className="inline-flex min-h-[36px] cursor-pointer items-center rounded-full bg-[var(--color-primary-subtle)] px-3 text-sm font-medium text-[var(--color-primary)] hover:bg-[var(--color-primary-muted)]"
                  >
                    {word}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : hits.length === 0 ? (
          <div className="p-4">
            <p className="font-semibold">{fill(labels.none, { q: query.trim() })}</p>
            <p className="text-sm text-[var(--color-text-muted)]">{labels.noneHint}</p>
          </div>
        ) : (
          <>
            <ul aria-label={status} className="max-h-[60vh] overflow-auto py-1">
              {hits.map((hit) => {
                const doc = bySlug.get(hit.slug);
                if (!doc) return null;
                return (
                  <li key={hit.slug}>
                    <a
                      href={`/${locale}/help/${hit.slug}`}
                      data-help-hit=""
                      className="flex flex-col gap-0.5 px-4 py-3 text-[var(--color-text)] no-underline outline-none hover:bg-[var(--color-primary-subtle)] focus-visible:bg-[var(--color-primary-subtle)] focus-visible:shadow-[inset_4px_0_0_var(--color-primary)]"
                    >
                      <span className="text-xs font-semibold uppercase tracking-wide text-[var(--color-primary)]">
                        {doc.category}
                      </span>
                      <span className="font-semibold">
                        <Highlighted text={doc.title} query={query} />
                      </span>
                      <span className="line-clamp-2 text-sm text-[var(--color-text-muted)]">
                        <Highlighted text={hit.snippet} query={query} />
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
            <p className="hidden border-t border-[var(--color-border)] px-4 py-2 text-xs text-[var(--color-text-muted)] md:block">
              {labels.keyboardHint}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
