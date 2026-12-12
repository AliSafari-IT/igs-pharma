// The signed-out home (public-home.tsx): the way in for staff, the way to the webshop for anyone
// else, and nothing the nonce CSP would block.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PublicHome } from "../src/components/public-home";

const render = (webshopUrl: string | undefined) =>
  renderToStaticMarkup(createElement(PublicHome, { webshopUrl }));

describe("PublicHome", () => {
  it("leads staff to sign in, with one h1", () => {
    const html = render("https://shop.example/");
    expect(html).toContain('href="/sign-in"');
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
  });

  it("sends everyone else to the configured webshop", () => {
    const html = render("https://shop.example/");
    expect(html.match(/href="https:\/\/shop\.example\/"/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it("links to no shop when the storefront address is not configured", () => {
    const html = render(undefined);
    expect(html).not.toMatch(/href="https?:/);
    expect(html).toContain("webshop");
  });

  it("carries no inline script or style attribute (nonce CSP)", () => {
    const html = render("https://shop.example/");
    expect(html).not.toContain("<script");
    expect(html).not.toMatch(/\sstyle=/);
  });

  it("keeps every drawing out of the accessibility tree", () => {
    const html = render("https://shop.example/");
    const svgs = html.match(/<svg[^>]*>/g) ?? [];
    expect(svgs.length).toBeGreaterThan(0);
    for (const svg of svgs) expect(svg).toContain('aria-hidden="true"');
  });
});
