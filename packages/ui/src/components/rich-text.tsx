import type React from "react";

import { cn } from "../utils";
import { Link } from "./link";

/**
 * A long text written in a small, safe Markdown subset (the shop's legal pages): `## heading`,
 * `### subheading`, paragraphs (a blank line between them), `- ` or `1. ` lists, `| tables |`,
 * `**bold**` and `[links](href)`. No HTML is ever interpreted: everything else is shown as text, so
 * what staff type can never inject markup or script. A link whose address is not a site path, an
 * `https:` link, `mailto:` or `tel:` is shown as plain text.
 */

export type RichBlock =
  | { readonly kind: "heading"; readonly level: 2 | 3; readonly text: string; readonly id: string }
  | { readonly kind: "paragraph"; readonly text: string }
  | { readonly kind: "list"; readonly ordered: boolean; readonly items: readonly string[] }
  | {
      readonly kind: "table";
      readonly head: readonly string[];
      readonly rows: readonly (readonly string[])[];
    };

const slug = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "section";

const cells = (line: string): string[] =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());

const BULLET = /^\s*[-*]\s+/;
const NUMBERED = /^\s*\d+[.)]\s+/;
const TABLE_RULE = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;

/** The blocks of a text. Pure; headings get unique ids for a table of contents. */
export function parseRichText(source: string): RichBlock[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: RichBlock[] = [];
  const used = new Map<string, number>();
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    if (line.trim() === "") {
      i += 1;
      continue;
    }
    const heading = /^(#{2,3})\s+(.*)$/.exec(line);
    if (heading) {
      const text = (heading[2] ?? "").trim();
      const base = slug(text);
      const seen = used.get(base) ?? 0;
      used.set(base, seen + 1);
      blocks.push({
        kind: "heading",
        level: heading[1] === "##" ? 2 : 3,
        text,
        id: seen === 0 ? base : `${base}-${seen + 1}`,
      });
      i += 1;
      continue;
    }
    if (line.trim().startsWith("|") && TABLE_RULE.test(lines[i + 1] ?? "")) {
      const head = cells(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && (lines[i] ?? "").trim().startsWith("|")) {
        rows.push(cells(lines[i] ?? ""));
        i += 1;
      }
      blocks.push({ kind: "table", head, rows });
      continue;
    }
    if (BULLET.test(line) || NUMBERED.test(line)) {
      const ordered = NUMBERED.test(line);
      const marker = ordered ? NUMBERED : BULLET;
      const items: string[] = [];
      while (i < lines.length && marker.test(lines[i] ?? "")) {
        items.push((lines[i] ?? "").replace(marker, "").trim());
        i += 1;
        // a following indented line continues the item
        while (
          i < lines.length &&
          /^\s{2,}\S/.test(lines[i] ?? "") &&
          !marker.test(lines[i] ?? "")
        ) {
          items[items.length - 1] += ` ${(lines[i] ?? "").trim()}`;
          i += 1;
        }
      }
      blocks.push({ kind: "list", ordered, items });
      continue;
    }
    const paragraph: string[] = [];
    while (
      i < lines.length &&
      (lines[i] ?? "").trim() !== "" &&
      !/^#{2,3}\s/.test(lines[i] ?? "") &&
      !BULLET.test(lines[i] ?? "") &&
      !NUMBERED.test(lines[i] ?? "") &&
      !(lines[i] ?? "").trim().startsWith("|")
    ) {
      paragraph.push((lines[i] ?? "").trim());
      i += 1;
    }
    if (paragraph.length === 0) {
      // a lone "|" line that is not a table: show it as text
      paragraph.push(line.trim());
      i += 1;
    }
    blocks.push({ kind: "paragraph", text: paragraph.join(" ") });
  }
  return blocks;
}

/** Whether `href` may become a link: a site path, an anchor, https, mailto or tel. */
export const isSafeHref = (href: string): boolean =>
  /^(\/(?!\/)[^\s]*|#[\w-]+|https:\/\/[^\s]+|mailto:[^\s@]+@[^\s@]+|tel:\+?[\d\s]+)$/.test(href);

const INLINE = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

function inline(
  text: string,
  resolveHref: (href: string) => string,
  key: string,
): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let last = 0;
  let n = 0;
  for (const match of text.matchAll(INLINE)) {
    const at = match.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    const k = `${key}-${n++}`;
    if (match[1] !== undefined) {
      out.push(<strong key={k}>{inline(match[1], resolveHref, k)}</strong>);
    } else {
      const label = match[2] ?? "";
      const href = match[3] ?? "";
      if (isSafeHref(href)) {
        const external = href.startsWith("https://");
        out.push(
          <Link
            key={k}
            href={resolveHref(href)}
            {...(external ? { rel: "noopener noreferrer" } : {})}
          >
            {inline(label, resolveHref, k)}
          </Link>,
        );
      } else {
        out.push(match[0]);
      }
    }
    last = at + match[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export interface RichTextProps {
  readonly source: string;
  /** Turns a site path into the URL to link to (for example to add the language prefix). */
  readonly resolveHref?: (href: string) => string;
  /** A list of the `##` headings above the text, linking to them. Its title, e.g. "Contents". */
  readonly tocTitle?: string;
  readonly className?: string;
}

export function RichText({ source, resolveHref = (h) => h, tocTitle, className }: RichTextProps) {
  const blocks = parseRichText(source);
  const toc = blocks.filter(
    (b): b is Extract<RichBlock, { kind: "heading" }> => b.kind === "heading" && b.level === 2,
  );
  return (
    <div className={cn("flex max-w-prose flex-col gap-4 leading-relaxed", className)}>
      {tocTitle && toc.length > 2 ? (
        <nav
          aria-label={tocTitle}
          className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4"
        >
          <p className="font-semibold">{tocTitle}</p>
          <ol className="mt-2 flex flex-col gap-1 text-sm">
            {toc.map((h) => (
              <li key={h.id}>
                <Link href={`#${h.id}`}>{h.text}</Link>
              </li>
            ))}
          </ol>
        </nav>
      ) : null}
      {blocks.map((block, index) => {
        const key = `b${index}`;
        switch (block.kind) {
          case "heading":
            return block.level === 2 ? (
              <h2
                key={key}
                id={block.id}
                className="mt-4 scroll-mt-24 font-display text-2xl font-medium text-[var(--color-primary)]"
              >
                {inline(block.text, resolveHref, key)}
              </h2>
            ) : (
              <h3 key={key} id={block.id} className="mt-2 scroll-mt-24 text-lg font-semibold">
                {inline(block.text, resolveHref, key)}
              </h3>
            );
          case "paragraph":
            return <p key={key}>{inline(block.text, resolveHref, key)}</p>;
          case "list": {
            const items = block.items.map((item, j) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: the items of a static text
              <li key={j}>{inline(item, resolveHref, `${key}-${j}`)}</li>
            ));
            return block.ordered ? (
              <ol key={key} className="flex list-decimal flex-col gap-1 pl-6">
                {items}
              </ol>
            ) : (
              <ul key={key} className="flex list-disc flex-col gap-1 pl-6">
                {items}
              </ul>
            );
          }
          case "table":
            return (
              <div key={key} className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr>
                      {block.head.map((cell, j) => (
                        <th
                          // biome-ignore lint/suspicious/noArrayIndexKey: the cells of a static text
                          key={j}
                          scope="col"
                          className="border-b-2 border-[var(--color-border)] px-3 py-2 font-semibold"
                        >
                          {inline(cell, resolveHref, `${key}-h${j}`)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, r) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: the rows of a static text
                      <tr key={r}>
                        {row.map((cell, j) => (
                          <td
                            // biome-ignore lint/suspicious/noArrayIndexKey: the cells of a static text
                            key={j}
                            className="border-b border-[var(--color-border)] px-3 py-2 align-top"
                          >
                            {inline(cell, resolveHref, `${key}-${r}-${j}`)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}
