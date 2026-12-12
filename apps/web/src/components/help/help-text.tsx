import type { ReactNode } from "react";

/** A site path gets the visitor's language in front; anything else stays as it is. */
export function localHref(href: string, locale: string): string {
  return href.startsWith("/") && !href.startsWith("//") ? `/${locale}${href}` : href;
}

/**
 * A line of help text with its marks: `**bold**` and `[text](/path)`. Nothing else is read as
 * markup, and the text is never put in as HTML.
 */
export function HelpText({ text, locale }: { readonly text: string; readonly locale: string }) {
  const nodes: ReactNode[] = [];
  const pattern = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0;
    if (start > last) nodes.push(text.slice(last, start));
    if (match[1] !== undefined) {
      nodes.push(
        <strong key={start} className="font-semibold text-[var(--color-text)]">
          {match[1]}
        </strong>,
      );
    } else {
      nodes.push(
        <a
          key={start}
          href={localHref(match[3] ?? "", locale)}
          className="font-medium text-[var(--color-primary)] underline underline-offset-2 hover:decoration-2"
        >
          {match[2]}
        </a>,
      );
    }
    last = start + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return <>{nodes}</>;
}
