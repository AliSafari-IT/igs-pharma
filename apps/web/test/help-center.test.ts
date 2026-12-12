import { describe, expect, it } from "vitest";

import {
  HELP_ARTICLES,
  HELP_ARTICLE_SLUGS,
  HELP_CATEGORIES,
  HELP_COPY,
  HELP_LOCALES,
  type HelpContext,
  anchorOf,
  articleBlocks,
  articleBySlug,
  articleText,
  blockApplies,
  helpLocale,
  helpSearchDocs,
  plainText,
  readingMinutes,
  visibleArticles,
} from "../src/help";
import {
  buildIndex,
  editDistance,
  highlightRanges,
  normalize,
  searchHelp,
  wordMatch,
} from "../src/help/search";

const ALL_ON: HelpContext = { cart: true, accounts: true, homeDelivery: true, signIn: "password" };
const ALL_OFF: HelpContext = { cart: false, accounts: false, homeDelivery: false, signIn: "code" };

describe("the Help Center's articles", () => {
  it("lists every article once, in a known topic, with related articles that exist", () => {
    expect(HELP_ARTICLES.map((a) => a.slug).sort()).toEqual([...HELP_ARTICLE_SLUGS].sort());
    for (const article of HELP_ARTICLES) {
      expect(HELP_CATEGORIES).toContain(article.category);
      for (const slug of article.related) {
        expect(HELP_ARTICLE_SLUGS).toContain(slug);
        expect(slug).not.toBe(article.slug);
      }
    }
  });

  it("has every article and label in every language, none of them empty", () => {
    for (const locale of HELP_LOCALES) {
      const copy = HELP_COPY[locale];
      for (const [key, value] of Object.entries(copy.ui)) {
        expect(
          Array.isArray(value) ? value.length : String(value).trim(),
          `${locale} ui.${key}`,
        ).toBeTruthy();
      }
      for (const category of HELP_CATEGORIES) {
        expect(copy.categories[category].title.trim()).not.toBe("");
      }
      for (const slug of HELP_ARTICLE_SLUGS) {
        const words = copy.articles[slug];
        expect(words.title.trim(), `${locale}/${slug}`).not.toBe("");
        expect(words.summary.trim(), `${locale}/${slug}`).not.toBe("");
        expect(words.blocks.length, `${locale}/${slug}`).toBeGreaterThan(0);
        expect(words.keywords.length, `${locale}/${slug}`).toBeGreaterThan(0);
      }
    }
  });

  it("gives every language the same blocks in the same order, so no language says less", () => {
    for (const slug of HELP_ARTICLE_SLUGS) {
      const shape = (l: (typeof HELP_LOCALES)[number]) =>
        HELP_COPY[l].articles[slug].blocks.map(
          (b) => `${b.type}:${b.when ?? ""}:${"items" in b ? b.items.length : 1}`,
        );
      for (const locale of HELP_LOCALES)
        expect(shape(locale), `${locale}/${slug}`).toEqual(shape("en"));
    }
  });

  it("links only to help articles and legal pages that exist", () => {
    const targets = new Set([
      ...HELP_ARTICLE_SLUGS.map((s) => `/help/${s}`),
      "/legal/privacy",
      "/legal/cookies",
      "/legal/terms",
    ]);
    for (const locale of HELP_LOCALES) {
      for (const slug of HELP_ARTICLE_SLUGS) {
        const text = JSON.stringify(HELP_COPY[locale].articles[slug].blocks);
        for (const match of text.matchAll(/\]\((\/[^)]+)\)/g)) {
          expect(targets.has(match[1] ?? ""), `${locale}/${slug} → ${match[1]}`).toBe(true);
        }
      }
    }
  });

  it("leaves out the articles about features that are off, and the blocks for the other sign-in", () => {
    expect(visibleArticles(ALL_ON)).toHaveLength(HELP_ARTICLES.length);
    const off = visibleArticles(ALL_OFF).map((a) => a.slug);
    expect(off).not.toContain("add-to-cart");
    expect(off).not.toContain("create-account");
    expect(off).not.toContain("home-delivery");
    expect(off).toContain("search-products");
    expect(articleBySlug("place-order", ALL_OFF)).toBeUndefined();
    expect(articleBySlug("place-order", ALL_ON)?.slug).toBe("place-order");
    expect(articleBySlug("nope", ALL_ON)).toBeUndefined();

    const signIn = HELP_COPY.en.articles["sign-in"];
    const password = articleText(signIn, ALL_ON);
    const code = articleText(signIn, { ...ALL_ON, signIn: "code" });
    expect(password).toContain("Forgotten your password?");
    expect(code).not.toContain("Forgotten your password?");
    expect(code).toContain("6-digit code");
    expect(blockApplies({ type: "p", text: "x", when: "!cart" }, ALL_ON)).toBe(false);
    expect(blockApplies({ type: "p", text: "x", when: "!cart" }, ALL_OFF)).toBe(true);
    expect(articleBlocks(HELP_COPY.en.articles["how-it-works"], ALL_OFF).length).toBeGreaterThan(0);
  });

  it("strips marks, makes anchors and counts reading time", () => {
    expect(plainText("Press **Pay now**, see [Pay](/help/payment).")).toBe(
      "Press Pay now, see Pay.",
    );
    expect(anchorOf("Forgotten your **password**?")).toBe("forgotten-your-password");
    expect(anchorOf("Après le paiement")).toBe("apres-le-paiement");
    expect(readingMinutes("one two")).toBe(1);
    expect(readingMinutes(Array(1000).fill("w").join(" "))).toBe(5);
    expect(helpLocale("fr")).toBe("fr");
    expect(helpLocale("es")).toBeNull();
  });
});

describe("the Help Center's search", () => {
  const index = (locale: (typeof HELP_LOCALES)[number], context = ALL_ON) =>
    buildIndex(helpSearchDocs(locale, context));
  const first = (locale: (typeof HELP_LOCALES)[number], q: string, context = ALL_ON) =>
    searchHelp(index(locale, context), q)[0]?.slug;

  it("normalises accents, case and ß", () => {
    expect(normalize("Élément  Straße!")).toBe("element strasse");
    expect(editDistance("pasword", "password")).toBe(1);
    expect(editDistance("teh", "the")).toBe(1);
    expect(wordMatch("deliv", "delivery")).toBe(0.8);
    expect(wordMatch("pasword", "password")).toBe(0.6);
    expect(wordMatch("ab", "xy")).toBe(0);
  });

  it("finds the obvious article in every language", () => {
    expect(first("en", "pay")).toBe("payment");
    expect(first("en", "forgot password")).toBe("sign-in");
    expect(first("en", "pick up")).toBe("pickup");
    expect(first("nl", "afhalen")).toBe("pickup");
    expect(first("nl", "wachtwoord vergeten")).toBe("sign-in");
    expect(first("fr", "livraison")).toBe("home-delivery");
    expect(first("fr", "mot de passe oublie")).toBe("sign-in");
    expect(first("de", "bezahlen")).toBe("payment");
    expect(first("de", "lieferung")).toBe("home-delivery");
  });

  it("forgives a typo and a word cut short", () => {
    expect(first("en", "pasword")).toBe("sign-in");
    expect(first("en", "bancontakt")).toBe("payment");
    expect(first("en", "privac")).toBe("privacy");
  });

  it("answers nothing under 2 letters, and nothing for nonsense", () => {
    expect(searchHelp(index("en"), "a")).toEqual([]);
    expect(searchHelp(index("en"), "   ")).toEqual([]);
    expect(searchHelp(index("en"), "zzqxv")).toEqual([]);
  });

  it("never finds an article about a feature that is off", () => {
    const slugs = searchHelp(index("en", ALL_OFF), "delivery cart checkout").map((h) => h.slug);
    expect(slugs).not.toContain("home-delivery");
    expect(slugs).not.toContain("place-order");
  });

  it("marks the matched letters for highlighting", () => {
    const text = "Pay for your order";
    const ranges = highlightRanges(text, "pay ord");
    expect(ranges.map(([s, e]) => text.slice(s, e))).toEqual(["Pay", "ord"]);
    expect(
      highlightRanges("Paiement sécurisé", "securise").map(([s, e]) =>
        "Paiement sécurisé".slice(s, e),
      ),
    ).toEqual(["sécurisé"]);
  });

  it("puts an article with every word typed before one with only some", () => {
    const hits = searchHelp(index("en"), "igs pharma often");
    expect(hits[0]?.slug).toBe("mobile-app");
  });

  it("highlights just the typed letters of a word with ß", () => {
    expect(highlightRanges("Straße", "strass").map(([s, e]) => "Straße".slice(s, e))).toEqual([
      "Straß",
    ]);
  });
});

describe("the Help Center follows the shop's switches in its steps", () => {
  it("names only the phone tabs that exist", () => {
    const text = articleText(HELP_COPY.en.articles["mobile-app"], ALL_OFF);
    expect(text).not.toContain("Cart");
    expect(text).not.toContain("Account");
    expect(articleText(HELP_COPY.en.articles["mobile-app"], ALL_ON)).toContain("Cart");
  });

  it("offers no delivery choice at checkout while home delivery is off", () => {
    const pickupOnly = { ...ALL_ON, homeDelivery: false };
    expect(articleText(HELP_COPY.en.articles["place-order"], pickupOnly)).not.toContain("delivery");
    expect(articleText(HELP_COPY.en.articles["place-order"], ALL_ON)).toContain(
      "Pickup or delivery",
    );
  });
});
