/**
 * The storefront's Help Center: the shape of its articles, the list of topics and the articles in
 * each, kept free of React and Next so it is unit-tested. The words live per language in
 * `./content/*.ts`; TypeScript refuses a language that misses an article or a label.
 *
 * An article describes what the shop does today. One that is about a feature behind a flag (the
 * cart, accounts, home delivery) is left out while the flag is off, and a block can say it is only
 * for one sign-in mode, so the help never promises what the shop does not do.
 */

export const HELP_LOCALES = ["nl", "fr", "de", "en"] as const;
export type HelpLocale = (typeof HELP_LOCALES)[number];

/** The visitor's language from the URL, or `null` for one the Help Center does not have. */
export function helpLocale(value: string): HelpLocale | null {
  return (HELP_LOCALES as readonly string[]).includes(value) ? (value as HelpLocale) : null;
}

export const HELP_CATEGORIES = [
  "start",
  "find",
  "cart",
  "order",
  "delivery",
  "follow",
  "account",
  "safety",
] as const;
export type HelpCategoryId = (typeof HELP_CATEGORIES)[number];

/** The animated drawings of `components/help/illustrations.tsx`. */
export const HELP_ILLUSTRATIONS = [
  "hero",
  "journey",
  "launch",
  "globe",
  "phone",
  "search",
  "shelves",
  "product",
  "cart",
  "quantity",
  "list",
  "checkout",
  "timer",
  "payment",
  "pharmacist",
  "pickup",
  "van",
  "tracking",
  "orders",
  "envelope",
  "key",
  "pin",
  "fingerprint",
  "privacy",
  "moon",
  "badge",
  "chat",
] as const;
export type HelpIllustration = (typeof HELP_ILLUSTRATIONS)[number];

/** What the shop has switched on, and how customers sign in. */
export interface HelpContext {
  readonly cart: boolean;
  readonly accounts: boolean;
  readonly homeDelivery: boolean;
  /** `password`: e-mail and password; `code`: an e-mail code or a passkey (app-auth). */
  readonly signIn: "password" | "code";
}

export type HelpFeature = "cart" | "accounts" | "homeDelivery";
/** A block only for one situation: a sign-in mode, or a feature that is on (`!` for off). */
export type HelpCondition = "password" | "code" | HelpFeature | `!${HelpFeature}`;

export type HelpTone = "info" | "progress" | "done" | "stop";

/**
 * A piece of an article. Text may carry `**bold**` and `[a link](/help/slug)`: a path starting with
 * `/` gets the visitor's language in front.
 */
export type HelpBlock = (
  | { readonly type: "p"; readonly text: string }
  | { readonly type: "h"; readonly text: string }
  | { readonly type: "steps"; readonly items: readonly string[] }
  | { readonly type: "list"; readonly items: readonly string[] }
  | { readonly type: "tip"; readonly text: string }
  | { readonly type: "warn"; readonly text: string }
  | {
      readonly type: "faq";
      readonly items: readonly { readonly q: string; readonly a: string }[];
    }
  | {
      readonly type: "statuses";
      readonly items: readonly {
        readonly label: string;
        readonly text: string;
        readonly tone: HelpTone;
      }[];
    }
) & { readonly when?: HelpCondition };

export interface HelpArticleCopy {
  readonly title: string;
  /** One sentence: shown in lists, in search results and as the page description. */
  readonly summary: string;
  /** Words people may type that are not in the text (synonyms, typos, other ways to say it). */
  readonly keywords: readonly string[];
  readonly blocks: readonly HelpBlock[];
}

export interface HelpArticle {
  readonly slug: HelpArticleSlug;
  readonly category: HelpCategoryId;
  readonly illustration: HelpIllustration;
  /** Left out while this feature is off. */
  readonly requires?: HelpFeature;
  readonly related: readonly HelpArticleSlug[];
  /** Shown under "Popular" on the Help Center home. */
  readonly popular?: boolean;
}

export const HELP_ARTICLE_SLUGS = [
  "how-it-works",
  "shop-preview",
  "language-and-theme",
  "mobile-app",
  "search-products",
  "browse-categories",
  "product-page",
  "add-to-cart",
  "change-cart",
  "list-from-app",
  "place-order",
  "reservation",
  "payment",
  "pharmacist-check",
  "pickup",
  "home-delivery",
  "track-order",
  "order-history",
  "create-account",
  "sign-in",
  "details-and-addresses",
  "account-security",
  "privacy",
  "medicine-safety",
  "trusted-pharmacy",
  "contact",
] as const;
export type HelpArticleSlug = (typeof HELP_ARTICLE_SLUGS)[number];

/** In the order they are listed: each topic shows its articles in this order. */
export const HELP_ARTICLES: readonly HelpArticle[] = [
  {
    slug: "how-it-works",
    category: "start",
    illustration: "journey",
    related: ["place-order", "pharmacist-check", "pickup"],
    popular: true,
  },
  {
    slug: "shop-preview",
    category: "start",
    illustration: "launch",
    related: ["how-it-works", "add-to-cart", "contact"],
  },
  {
    slug: "language-and-theme",
    category: "start",
    illustration: "globe",
    related: ["details-and-addresses", "mobile-app"],
  },
  {
    slug: "mobile-app",
    category: "start",
    illustration: "phone",
    related: ["list-from-app", "search-products"],
  },
  {
    slug: "search-products",
    category: "find",
    illustration: "search",
    related: ["browse-categories", "product-page"],
    popular: true,
  },
  {
    slug: "browse-categories",
    category: "find",
    illustration: "shelves",
    related: ["search-products", "product-page"],
  },
  {
    slug: "product-page",
    category: "find",
    illustration: "product",
    related: ["add-to-cart", "medicine-safety"],
  },
  {
    slug: "add-to-cart",
    category: "cart",
    illustration: "cart",
    requires: "cart",
    related: ["change-cart", "place-order"],
    popular: true,
  },
  {
    slug: "change-cart",
    category: "cart",
    illustration: "quantity",
    requires: "cart",
    related: ["add-to-cart", "place-order"],
  },
  {
    slug: "list-from-app",
    category: "cart",
    illustration: "list",
    requires: "cart",
    related: ["mobile-app", "change-cart"],
  },
  {
    slug: "place-order",
    category: "order",
    illustration: "checkout",
    requires: "cart",
    related: ["payment", "reservation", "pickup"],
    popular: true,
  },
  {
    slug: "reservation",
    category: "order",
    illustration: "timer",
    requires: "cart",
    related: ["place-order", "payment"],
  },
  {
    slug: "payment",
    category: "order",
    illustration: "payment",
    requires: "cart",
    related: ["place-order", "track-order"],
    popular: true,
  },
  {
    slug: "pharmacist-check",
    category: "order",
    illustration: "pharmacist",
    related: ["medicine-safety", "track-order"],
  },
  {
    slug: "pickup",
    category: "delivery",
    illustration: "pickup",
    requires: "cart",
    related: ["track-order", "contact"],
    popular: true,
  },
  {
    slug: "home-delivery",
    category: "delivery",
    illustration: "van",
    requires: "homeDelivery",
    related: ["track-order", "details-and-addresses"],
  },
  {
    slug: "track-order",
    category: "follow",
    illustration: "tracking",
    requires: "cart",
    related: ["order-history", "payment"],
    popular: true,
  },
  {
    slug: "order-history",
    category: "follow",
    illustration: "orders",
    requires: "accounts",
    related: ["track-order", "sign-in"],
  },
  {
    slug: "create-account",
    category: "account",
    illustration: "envelope",
    requires: "accounts",
    related: ["sign-in", "details-and-addresses"],
    popular: true,
  },
  {
    slug: "sign-in",
    category: "account",
    illustration: "key",
    requires: "accounts",
    related: ["create-account", "account-security"],
  },
  {
    slug: "details-and-addresses",
    category: "account",
    illustration: "pin",
    requires: "accounts",
    related: ["place-order", "home-delivery"],
  },
  {
    slug: "account-security",
    category: "account",
    illustration: "fingerprint",
    requires: "accounts",
    related: ["sign-in", "privacy"],
  },
  {
    slug: "privacy",
    category: "safety",
    illustration: "privacy",
    related: ["account-security", "contact"],
  },
  {
    slug: "medicine-safety",
    category: "safety",
    illustration: "moon",
    related: ["pharmacist-check", "contact"],
    popular: true,
  },
  {
    slug: "trusted-pharmacy",
    category: "safety",
    illustration: "badge",
    related: ["medicine-safety", "contact"],
  },
  {
    slug: "contact",
    category: "safety",
    illustration: "chat",
    related: ["medicine-safety", "track-order"],
  },
];

/** The drawing on each topic's card. */
export const HELP_CATEGORY_ILLUSTRATION: Record<HelpCategoryId, HelpIllustration> = {
  start: "journey",
  find: "search",
  cart: "cart",
  order: "checkout",
  delivery: "van",
  follow: "tracking",
  account: "key",
  safety: "privacy",
};

/** The labels and texts around the articles (headings, search, buttons). */
export interface HelpUiCopy {
  readonly title: string;
  readonly metaDescription: string;
  readonly heroKicker: string;
  readonly heroTitle: string;
  readonly heroIntro: string;
  readonly searchLabel: string;
  readonly searchPlaceholder: string;
  readonly searchSubmit: string;
  readonly searchShortcut: string;
  /** `{count}` and `{q}` are filled in. */
  readonly searchResults: string;
  readonly searchResultsOne: string;
  readonly searchNone: string;
  readonly searchNoneHint: string;
  readonly searchSuggestions: string;
  readonly searchClear: string;
  readonly searchKeyboardHint: string;
  readonly popularHeading: string;
  readonly topicsHeading: string;
  readonly allArticlesHeading: string;
  /** `{count}` is filled in. */
  readonly articleCount: string;
  readonly articleCountOne: string;
  readonly browseTopic: string;
  readonly contents: string;
  readonly onThisPage: string;
  readonly related: string;
  readonly previous: string;
  readonly next: string;
  readonly backToHelp: string;
  readonly documentsNav: string;
  readonly stillNeedHelp: string;
  readonly stillNeedHelpText: string;
  readonly callUs: string;
  readonly mailUs: string;
  readonly emergency: string;
  readonly emergencyText: string;
  readonly tip: string;
  readonly warn: string;
  readonly faq: string;
  readonly readingTime: string;
  readonly footerLink: string;
  readonly headerLink: string;
  readonly suggestions: readonly string[];
}

export interface HelpCopy {
  readonly ui: HelpUiCopy;
  readonly categories: Record<HelpCategoryId, { readonly title: string; readonly blurb: string }>;
  readonly articles: Record<HelpArticleSlug, HelpArticleCopy>;
}

function featureOn(context: HelpContext, feature: HelpFeature): boolean {
  return context[feature];
}

/** Whether a block applies to this shop. */
export function blockApplies(block: HelpBlock, context: HelpContext): boolean {
  const when = block.when;
  if (!when) return true;
  if (when === "password" || when === "code") return context.signIn === when;
  if (when.startsWith("!")) return !featureOn(context, when.slice(1) as HelpFeature);
  return featureOn(context, when as HelpFeature);
}

/** The articles this shop has, in list order. */
export function visibleArticles(context: HelpContext): readonly HelpArticle[] {
  return HELP_ARTICLES.filter((a) => !a.requires || featureOn(context, a.requires));
}

export function articleBySlug(slug: string, context: HelpContext): HelpArticle | undefined {
  return visibleArticles(context).find((a) => a.slug === slug);
}

/** An article's blocks for this shop. */
export function articleBlocks(copy: HelpArticleCopy, context: HelpContext): readonly HelpBlock[] {
  return copy.blocks.filter((b) => blockApplies(b, context));
}

/** The text of a string with its `**bold**` and `[link](href)` marks taken out. */
export function plainText(text: string): string {
  return text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\*\*/g, "");
}

/** Every word of an article, for search and reading time. */
export function articleText(copy: HelpArticleCopy, context: HelpContext): string {
  const parts: string[] = [];
  for (const block of articleBlocks(copy, context)) {
    switch (block.type) {
      case "steps":
      case "list":
        parts.push(...block.items);
        break;
      case "faq":
        for (const item of block.items) parts.push(item.q, item.a);
        break;
      case "statuses":
        for (const item of block.items) parts.push(item.label, item.text);
        break;
      default:
        parts.push(block.text);
    }
  }
  return plainText(parts.join(" "));
}

/** Minutes to read, at 200 words a minute, at least 1. */
export function readingMinutes(text: string): number {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

/** A heading's anchor: lower case, no accents, dashes. */
export function anchorOf(text: string): string {
  return plainText(text)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** `{name}` placeholders filled in. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}
