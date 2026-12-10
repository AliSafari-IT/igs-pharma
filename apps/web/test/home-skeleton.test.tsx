import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { HomeSkeleton } from "../src/components/home-skeleton";
import { ProductCardsSkeleton } from "../src/components/listing-skeleton";

const html = () => renderToStaticMarkup(<HomeSkeleton label="Laden..." />);

describe("HomeSkeleton (#104, design-system §10.8)", () => {
  it('says "loading" once, in words, in an <output>', () => {
    const out = html();
    expect(out.match(/<output\b/g)).toHaveLength(1);
    expect(out).toContain('<output class="sr-only">Laden...</output>');
  });

  it("hides every placeholder from screen readers", () => {
    const out = html();
    // the two lists are hidden as a whole; the two heading bars outside them are hidden themselves
    expect(out.match(/<ul aria-hidden="true"/g)).toHaveLength(2);
    const outsideLists = out.replace(/<ul\b[\s\S]*?<\/ul>/g, "");
    const blocks = outsideLists.match(/<div aria-hidden="true"/g) ?? [];
    expect(blocks).toHaveLength(2);
  });

  it("mirrors CategoryGrid: 2/4 columns, a 4:3 panel per tile", () => {
    const out = html();
    expect(out).toContain("grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 lg:grid-cols-4");
    // four tile panels plus eight product pictures
    expect(out.match(/aspect-\[4\/3\]/g)).toHaveLength(12);
  });

  it("lays out the same two full-width bands as the loaded home", () => {
    const out = html();
    expect(out.match(/py-12 md:py-16/g)).toHaveLength(2);
  });

  it("mirrors ProductGrid for the latest products: 2/3/4 columns, eight cards, no extra top margin", () => {
    const out = html();
    expect(out).toContain(
      '<ul aria-hidden="true" class="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 xl:grid-cols-4"',
    );
    expect(out.match(/<li>/g)).toHaveLength(8);
  });

  it("uses no inline style and no script (the CSP stays as it is)", () => {
    const out = html();
    expect(out).not.toContain("style=");
    expect(out).not.toContain("<script");
  });
});

describe("ProductCardsSkeleton", () => {
  it("puts the caller's spacing before the grid classes", () => {
    const out = renderToStaticMarkup(<ProductCardsSkeleton cards={2} className="mt-4" />);
    expect(out).toContain(
      'class="mt-4 grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 xl:grid-cols-4"',
    );
    expect(out.match(/<li>/g)).toHaveLength(2);
  });
});
