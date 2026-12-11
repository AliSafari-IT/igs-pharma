import { describe, expect, it } from "vitest";

import {
  PROMO_CHUNK_BYTES,
  parseByteRange,
  promoAllowedOnPath,
  promoHref,
} from "../src/lib/promo-area";

describe("where the promo may show", () => {
  it("never on the cart, checkout, payment, orders, account or the way into a closed shop", () => {
    for (const path of [
      "/cart",
      "/cart?x=1",
      "/cart/from-list",
      "/checkout/abc",
      "/checkout/abc/pay",
      "/orders/1",
      "/account",
      "/account/sign-in",
      "/early-access",
    ]) {
      expect(promoAllowedOnPath(path), path).toBe(false);
    }
  });
  it("on the browsing pages", () => {
    for (const path of [
      "",
      "/",
      "/search?q=cartridge",
      "/c/verzorging",
      "/p/some-product",
      "/legal/privacy",
      "/cartoons",
    ]) {
      expect(promoAllowedOnPath(path), path).toBe(true);
    }
  });
});

describe("the button's link", () => {
  const locales = ["nl", "fr", "de", "en"];
  it("puts the visitor's language in front of a site path", () => {
    expect(promoHref("/search", "fr", locales)).toBe("/fr/search");
    expect(promoHref("/", "de", locales)).toBe("/de");
    expect(promoHref("/search?q=x", "nl", locales)).toBe("/nl/search?q=x");
  });
  it("leaves a path that names a language, and an https link, alone", () => {
    expect(promoHref("/en/search", "nl", locales)).toBe("/en/search");
    expect(promoHref("/fr", "nl", locales)).toBe("/fr");
    expect(promoHref("https://example.org/x", "nl", locales)).toBe("https://example.org/x");
    expect(promoHref("//evil.example", "nl", locales)).toBe("//evil.example");
  });
});

describe("byte ranges", () => {
  it("reads the forms a player sends", () => {
    expect(parseByteRange("bytes=0-99", 1000)).toEqual({ start: 0, end: 99 });
    expect(parseByteRange("bytes=500-", 1000)).toEqual({ start: 500, end: 999 });
    expect(parseByteRange("bytes=-100", 1000)).toEqual({ start: 900, end: 999 });
    expect(parseByteRange("bytes=900-5000", 1000)).toEqual({ start: 900, end: 999 });
    expect(parseByteRange("bytes=-5000", 1000)).toEqual({ start: 0, end: 999 });
  });
  it("answers the whole file without a usable range, 416 for an impossible one", () => {
    for (const header of [null, "", "items=0-1", "bytes=", "bytes=0-1,5-6", "garbage"]) {
      expect(parseByteRange(header, 1000), String(header)).toBeNull();
    }
    for (const header of ["bytes=1000-", "bytes=1500-1600", "bytes=50-10", "bytes=-0"]) {
      expect(parseByteRange(header, 1000), header).toBe("unsatisfiable");
    }
    expect(parseByteRange("bytes=0-1", 0)).toBe("unsatisfiable");
  });
  it("answers in chunks", () => expect(PROMO_CHUNK_BYTES).toBe(4 * 1024 * 1024));
});
