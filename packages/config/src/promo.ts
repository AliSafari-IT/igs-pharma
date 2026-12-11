/**
 * The pure rules of the "What's new" promo (igs-pharma#268): no database, no clock of its own. The
 * commands, the public read and the tests all go through these.
 */

export const PROMO_LOCALES = ["nl", "fr", "de", "en"] as const;
export type PromoLocale = (typeof PROMO_LOCALES)[number];
/** The language every missing translation or video falls back to; its text is required. */
export const PROMO_FALLBACK_LOCALE: PromoLocale = "nl";

export const PROMO_AUDIENCES = ["storefront"] as const;
export type PromoAudience = (typeof PROMO_AUDIENCES)[number];

export const PROMO_LIMITS = {
  title: 120,
  body: 400,
  buttonText: 40,
  link: 500,
  mediaBytes: 50 * 1024 * 1024,
} as const;

export const PROMO_MEDIA_TYPES = ["video/mp4", "video/webm", "video/quicktime"] as const;
export type PromoMediaType = (typeof PROMO_MEDIA_TYPES)[number];

export interface PromoLocaleText {
  readonly title: string;
  readonly text: string;
  readonly buttonText: string;
  /** A video for this language only; `null`: the shared video applies. */
  readonly mediaId: string | null;
}

export type PromoTexts = Record<PromoLocale, PromoLocaleText>;

export interface PromoContent {
  readonly enabled: boolean;
  readonly startsAt: Date | null;
  readonly endsAt: Date | null;
  readonly defaultMediaId: string | null;
  readonly linkUrl: string;
  readonly texts: PromoTexts;
}

/** The v1.0.0 launch copy (formal address): what the form starts with, until the owner changes it. */
export const STARTER_TEXTS: PromoTexts = {
  nl: {
    title: "Welkom in onze vernieuwde webshop",
    text: "Bestel uw apotheek- en verzorgingsproducten nu nog eenvoudiger online. Bekijk in 30 seconden hoe alles werkt.",
    buttonText: "Ontdek het aanbod",
    mediaId: null,
  },
  fr: {
    title: "Bienvenue sur notre nouvelle boutique en ligne",
    text: "Commandez vos produits de pharmacie et de soin encore plus facilement. Découvrez comment cela fonctionne en 30 secondes.",
    buttonText: "Découvrir la boutique",
    mediaId: null,
  },
  de: {
    title: "Willkommen in unserem neuen Online-Shop",
    text: "Bestellen Sie Ihre Apotheken- und Pflegeprodukte jetzt noch einfacher online. Sehen Sie in 30 Sekunden, wie es funktioniert.",
    buttonText: "Jetzt entdecken",
    mediaId: null,
  },
  en: {
    title: "Welcome to Our New Online Pharmacy",
    text: "Order your pharmacy and health essentials online with ease. Watch this 30-second guide to see what's new.",
    buttonText: "Start browsing",
    mediaId: null,
  },
};

export type PromoIssueCode =
  | "required"
  | "too_long"
  | "invalid_link"
  | "link_needed"
  | "invalid_window"
  | "video_needed";

export interface PromoIssue {
  /** `title.nl`, `linkUrl`, `endsAt`, `defaultMediaId`… */
  readonly path: string;
  readonly code: PromoIssueCode;
}

/** A button link: a site path (`/products`, not `//host`) or an `https://` URL, no spaces or control characters. */
export function isValidPromoLink(link: string): boolean {
  if (link === "") return true;
  if (link.length > PROMO_LIMITS.link) return false;
  // biome-ignore lint/suspicious/noControlCharactersInRegex: rejecting them is the point
  if (/[\s\u0000-\u001f\u007f\\]/.test(link)) return false;
  if (link.startsWith("/")) return !link.startsWith("//");
  try {
    const url = new URL(link);
    return (
      url.protocol === "https:" && url.hostname !== "" && url.username === "" && url.password === ""
    );
  } catch {
    return false;
  }
}

/** The video a language plays: its own, else the shared one, else Dutch's own. */
export function resolveMediaId(
  content: Pick<PromoContent, "defaultMediaId" | "texts">,
  locale: PromoLocale,
): string | null {
  return (
    content.texts[locale].mediaId ??
    content.defaultMediaId ??
    content.texts[PROMO_FALLBACK_LOCALE].mediaId
  );
}

/** Every problem with a promo about to be saved. Turning it on is stricter than saving a draft. */
export function validatePromo(content: PromoContent): readonly PromoIssue[] {
  const issues: PromoIssue[] = [];
  for (const locale of PROMO_LOCALES) {
    const t = content.texts[locale];
    if (t.title.length > PROMO_LIMITS.title)
      issues.push({ path: `title.${locale}`, code: "too_long" });
    if (t.text.length > PROMO_LIMITS.body)
      issues.push({ path: `text.${locale}`, code: "too_long" });
    if (t.buttonText.length > PROMO_LIMITS.buttonText) {
      issues.push({ path: `buttonText.${locale}`, code: "too_long" });
    }
  }
  if (!isValidPromoLink(content.linkUrl)) issues.push({ path: "linkUrl", code: "invalid_link" });
  if (content.startsAt && content.endsAt && content.endsAt <= content.startsAt) {
    issues.push({ path: "endsAt", code: "invalid_window" });
  }
  const nl = content.texts[PROMO_FALLBACK_LOCALE];
  if (content.enabled) {
    if (nl.title.trim() === "") issues.push({ path: "title.nl", code: "required" });
    if (nl.text.trim() === "") issues.push({ path: "text.nl", code: "required" });
    if (resolveMediaId(content, PROMO_FALLBACK_LOCALE) === null) {
      issues.push({ path: "defaultMediaId", code: "video_needed" });
    }
  }
  // a button needs somewhere to go (a link without a label simply shows no button)
  if (content.linkUrl === "") {
    for (const locale of PROMO_LOCALES) {
      if (content.texts[locale].buttonText.trim() !== "") {
        issues.push({ path: `buttonText.${locale}`, code: "link_needed" });
      }
    }
  }
  return issues;
}

/** Whether the promo may be shown at `now`: on, and inside its optional window. */
export function isLive(
  promo: {
    readonly enabled: boolean;
    readonly startsAt: Date | null;
    readonly endsAt: Date | null;
  },
  now: Date,
): boolean {
  if (!promo.enabled) return false;
  if (promo.startsAt && now < promo.startsAt) return false;
  if (promo.endsAt && now >= promo.endsAt) return false;
  return true;
}

/** What a visitor in one language sees. */
export interface PublicPromo {
  /** What the browser remembers as "seen"; "Show again to everyone" raises it. */
  readonly version: number;
  readonly locale: PromoLocale;
  readonly title: string;
  readonly text: string;
  /** `null` when there is no button (no label, or no link). */
  readonly button: { readonly label: string; readonly href: string } | null;
  /** Site-relative URL of the video, immutable per upload. */
  readonly videoSrc: string;
}

/** The URL a video is served from (the web app's route). */
export const promoVideoUrl = (mediaId: string): string => `/api/promo/media/${mediaId}`;

/** A translation falls back to Dutch field by field: an empty French title shows the Dutch one. */
export function resolvePublicPromo(
  content: PromoContent,
  version: number,
  locale: PromoLocale,
): PublicPromo | null {
  const mediaId = resolveMediaId(content, locale);
  const nl = content.texts[PROMO_FALLBACK_LOCALE];
  const own = content.texts[locale];
  const title = own.title.trim() || nl.title.trim();
  if (mediaId === null || title === "") return null;
  const label = own.buttonText.trim() || nl.buttonText.trim();
  return {
    version,
    locale,
    title,
    text: own.text.trim() || nl.text.trim(),
    button: label !== "" && content.linkUrl !== "" ? { label, href: content.linkUrl } : null,
    videoSrc: promoVideoUrl(mediaId),
  };
}

/**
 * Looks at the first bytes and says what a file really is. MP4 and MOV start with a box whose type is
 * `ftyp` (the brand tells MOV `qt  ` apart); WebM starts with the EBML magic `1A 45 DF A3` and a
 * `webm` DocType. Anything else, whatever its name or declared type, is refused.
 */
export function sniffVideoType(bytes: Uint8Array): PromoMediaType | null {
  if (bytes.length < 12) return null;
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (ascii(4, 8) === "ftyp") return ascii(8, 12) === "qt  " ? "video/quicktime" : "video/mp4";
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    const head = new TextDecoder("latin1").decode(bytes.subarray(0, Math.min(bytes.length, 64)));
    return head.includes("webm") ? "video/webm" : null;
  }
  return null;
}

/**
 * The browser's rule for "seen once per version": show when the visitor has not seen this version.
 * `seen` is whatever was stored (anything unparseable counts as never seen).
 */
export function shouldShowPromo(version: number, seen: string | null | undefined): boolean {
  if (seen === null || seen === undefined) return true;
  return !(/^\d{1,9}$/.test(seen) && Number(seen) === version);
}
