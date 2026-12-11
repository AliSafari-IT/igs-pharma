import { describe, expect, it } from "vitest";

import {
  type PromoContent,
  STARTER_TEXTS,
  isLive,
  isValidPromoLink,
  resolveMediaId,
  resolvePublicPromo,
  shouldShowPromo,
  sniffVideoType,
  validatePromo,
} from "./promo";

const VIDEO = "0197a1b2-0000-7000-8000-000000000001";
const FR_VIDEO = "0197a1b2-0000-7000-8000-000000000002";
const content = (over: Partial<PromoContent> = {}): PromoContent => ({
  enabled: true,
  startsAt: null,
  endsAt: null,
  defaultMediaId: VIDEO,
  linkUrl: "/products",
  texts: STARTER_TEXTS,
  ...over,
});

describe("once per version (the browser's rule)", () => {
  it("shows when nothing is remembered, or something else", () => {
    expect(shouldShowPromo(3, null)).toBe(true);
    expect(shouldShowPromo(3, undefined)).toBe(true);
    expect(shouldShowPromo(3, "")).toBe(true);
    expect(shouldShowPromo(3, "garbage")).toBe(true);
    expect(shouldShowPromo(3, "2")).toBe(true);
  });
  it("stays quiet once this version was seen, and shows again after a bump", () => {
    expect(shouldShowPromo(3, "3")).toBe(false);
    expect(shouldShowPromo(4, "3")).toBe(true);
  });
});

describe("the schedule", () => {
  const on = {
    enabled: true,
    startsAt: new Date("2027-01-10T00:00:00Z"),
    endsAt: new Date("2027-01-20T00:00:00Z"),
  };
  it("is live only when on and inside the window", () => {
    expect(isLive({ ...on, enabled: false }, new Date("2027-01-15T00:00:00Z"))).toBe(false);
    expect(isLive(on, new Date("2027-01-09T23:59:59Z"))).toBe(false);
    expect(isLive(on, new Date("2027-01-10T00:00:00Z"))).toBe(true);
    expect(isLive(on, new Date("2027-01-20T00:00:00Z"))).toBe(false);
    expect(isLive({ enabled: true, startsAt: null, endsAt: null }, new Date())).toBe(true);
  });
});

describe("languages and fallback to Dutch", () => {
  it("each language gets its own words", () => {
    const fr = resolvePublicPromo(content(), 2, "fr");
    expect(fr?.title).toBe(STARTER_TEXTS.fr.title);
    expect(fr?.button).toEqual({ label: "Découvrir la boutique", href: "/products" });
    expect(fr?.version).toBe(2);
  });
  it("a missing translation falls back to Dutch, field by field", () => {
    const texts = { ...STARTER_TEXTS, de: { ...STARTER_TEXTS.de, title: "", buttonText: "" } };
    const de = resolvePublicPromo(content({ texts }), 1, "de");
    expect(de?.title).toBe(STARTER_TEXTS.nl.title);
    expect(de?.text).toBe(STARTER_TEXTS.de.text);
    expect(de?.button?.label).toBe(STARTER_TEXTS.nl.buttonText);
  });
  it("a language video wins, then the shared one, then Dutch's own", () => {
    const texts = { ...STARTER_TEXTS, fr: { ...STARTER_TEXTS.fr, mediaId: FR_VIDEO } };
    expect(resolveMediaId(content({ texts }), "fr")).toBe(FR_VIDEO);
    expect(resolveMediaId(content({ texts }), "en")).toBe(VIDEO);
    const nlOnly = { ...STARTER_TEXTS, nl: { ...STARTER_TEXTS.nl, mediaId: FR_VIDEO } };
    expect(resolveMediaId(content({ texts: nlOnly, defaultMediaId: null }), "de")).toBe(FR_VIDEO);
    expect(resolvePublicPromo(content({ defaultMediaId: null }), 1, "nl")).toBeNull();
  });
  it("shows no button without a link", () => {
    expect(resolvePublicPromo(content({ linkUrl: "" }), 1, "nl")?.button).toBeNull();
  });
});

describe("validation", () => {
  it("accepts the starter copy once there is a video", () => {
    expect(validatePromo(content())).toEqual([]);
  });
  it("turning it on needs Dutch title, text and a video; a draft needs none", () => {
    const empty = { ...STARTER_TEXTS, nl: { title: " ", text: "", buttonText: "", mediaId: null } };
    const codes = validatePromo(content({ texts: empty, defaultMediaId: null })).map(
      (i) => `${i.path}:${i.code}`,
    );
    expect(codes).toEqual(["title.nl:required", "text.nl:required", "defaultMediaId:video_needed"]);
    expect(validatePromo(content({ enabled: false, texts: empty, defaultMediaId: null }))).toEqual(
      [],
    );
  });
  it("checks lengths, the window and a button without a link", () => {
    const long = { ...STARTER_TEXTS, fr: { ...STARTER_TEXTS.fr, title: "x".repeat(121) } };
    expect(validatePromo(content({ texts: long })).map((i) => i.path)).toEqual(["title.fr"]);
    const a = new Date("2027-02-01T00:00:00Z");
    expect(validatePromo(content({ startsAt: a, endsAt: a })).map((i) => i.code)).toEqual([
      "invalid_window",
    ]);
    expect(validatePromo(content({ linkUrl: "" })).every((i) => i.code === "link_needed")).toBe(
      true,
    );
  });
  it("links are a site path or an https URL, nothing else", () => {
    for (const ok of ["", "/", "/products?x=1", "https://igs-pharma.be/nl", "/nl/products#top"]) {
      expect(isValidPromoLink(ok), ok).toBe(true);
    }
    for (const bad of [
      "//evil.com",
      "http://x.be",
      "javascript:alert(1)",
      "data:text/html,x",
      "products",
      "/a b",
      "/a\\b",
      "https://u:p@x.be",
      "https://",
      "/\u0000",
    ]) {
      expect(isValidPromoLink(bad), bad).toBe(false);
    }
  });
});

describe("what a file really is", () => {
  const box = (brand: string) =>
    Uint8Array.from([
      0,
      0,
      0,
      24,
      ...[..."ftyp"].map((c) => c.charCodeAt(0)),
      ...[...brand].map((c) => c.charCodeAt(0)),
      0,
      0,
      0,
      0,
    ]);
  it("knows MP4, MOV and WebM by their first bytes", () => {
    expect(sniffVideoType(box("isom"))).toBe("video/mp4");
    expect(sniffVideoType(box("qt  "))).toBe("video/quicktime");
    const webm = new Uint8Array(40);
    webm.set([0x1a, 0x45, 0xdf, 0xa3]);
    webm.set([...new TextEncoder().encode("webm")], 20);
    expect(sniffVideoType(webm)).toBe("video/webm");
  });
  it("refuses everything else, whatever it is called", () => {
    expect(
      sniffVideoType(new TextEncoder().encode("<html><script>alert(1)</script></html>")),
    ).toBeNull();
    expect(sniffVideoType(new TextEncoder().encode("GIF89a......................."))).toBeNull();
    expect(sniffVideoType(new Uint8Array(4))).toBeNull();
    const mkv = new Uint8Array(40);
    mkv.set([0x1a, 0x45, 0xdf, 0xa3]);
    mkv.set([...new TextEncoder().encode("matroska")], 20);
    expect(sniffVideoType(mkv)).toBeNull();
  });
});
