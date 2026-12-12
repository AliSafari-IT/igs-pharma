import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { RichText, isSafeHref, parseRichText } from "./index";

describe("parseRichText", () => {
  it("reads headings, paragraphs, lists and tables", () => {
    const blocks = parseRichText(
      "Intro line one\nline two\n\n## 1. Who we are\n\n- a\n- b\n\n1. first\n2. second\n\n| A | B |\n| --- | --- |\n| x | y |\n\n### Détails\n## 1. Who we are",
    );
    expect(blocks.map((b) => b.kind)).toEqual([
      "paragraph",
      "heading",
      "list",
      "list",
      "table",
      "heading",
      "heading",
    ]);
    expect(blocks[0]).toEqual({ kind: "paragraph", text: "Intro line one line two" });
    expect(blocks[1]).toMatchObject({ level: 2, id: "1-who-we-are" });
    expect(blocks[3]).toMatchObject({ ordered: true, items: ["first", "second"] });
    expect(blocks[4]).toEqual({ kind: "table", head: ["A", "B"], rows: [["x", "y"]] });
    expect(blocks[5]).toMatchObject({ level: 3, id: "details" });
    // the same heading twice gets a unique id
    expect(blocks[6]).toMatchObject({ id: "1-who-we-are-2" });
  });
});

describe("RichText", () => {
  const html = (source: string, extra: Partial<Parameters<typeof RichText>[0]> = {}) =>
    renderToStaticMarkup(<RichText source={source} {...extra} />);

  it("never interprets HTML", () => {
    const out = html('<script>alert(1)</script> <img src=x onerror="x">');
    expect(out).not.toContain("<script");
    expect(out).not.toContain("<img");
    expect(out).toContain("&lt;script&gt;");
  });

  it("renders bold and safe links, and unsafe links as text", () => {
    const out = html(
      "**Bold** [privacy](/legal/privacy) [mail](mailto:a@b.be) [x](javascript:alert(1)) [ext](https://example.be)",
      { resolveHref: (h) => (h.startsWith("/") ? `/nl${h}` : h) },
    );
    expect(out).toContain("<strong>Bold</strong>");
    expect(out).toContain('href="/nl/legal/privacy"');
    expect(out).toContain('href="mailto:a@b.be"');
    expect(out).not.toContain('href="javascript:');
    expect(out).toContain("[x](javascript:alert(1))");
    expect(out).toContain('rel="noopener noreferrer"');
  });

  it("shows a table of contents when there are more than two sections", () => {
    const out = html("## One\n\n## Two\n\n## Three", { tocTitle: "Contents" });
    expect(out).toContain('aria-label="Contents"');
    expect(out).toContain('href="#one"');
    expect(html("## One\n\n## Two", { tocTitle: "Contents" })).not.toContain("Contents");
  });

  it("allows only site paths, anchors, https, mailto and tel", () => {
    for (const ok of ["/legal/terms", "#top", "https://a.be", "mailto:a@b.be", "tel:+32 2 000"]) {
      expect(isSafeHref(ok), ok).toBe(true);
    }
    for (const bad of ["//evil.com", "http://a.be", "javascript:x", "data:text/html,x", ""]) {
      expect(isSafeHref(bad), bad).toBe(false);
    }
  });
});
