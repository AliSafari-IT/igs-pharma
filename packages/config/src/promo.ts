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

// --- does the container really hold a video? --------------------------------------------------------

const u32 = (b: Uint8Array, at: number): number =>
  (b[at] ?? 0) * 0x1000000 +
  (((b[at + 1] ?? 0) << 16) | ((b[at + 2] ?? 0) << 8) | (b[at + 3] ?? 0));
const fourcc = (b: Uint8Array, at: number): string =>
  String.fromCharCode(...b.subarray(at, at + 4));

/** The boxes of an ISO base media file between `from` and `to`: `[type, payloadStart, end]`, only whole boxes. */
function* boxes(b: Uint8Array, from: number, to: number): Generator<[string, number, number]> {
  let at = from;
  while (at + 8 <= to) {
    let size = u32(b, at);
    let header = 8;
    if (size === 1) {
      if (at + 16 > to) return;
      size = u32(b, at + 8) * 0x100000000 + u32(b, at + 12);
      header = 16;
    } else if (size === 0) {
      size = to - at;
    }
    if (size < header || at + size > to) return; // truncated or nonsense: not a whole box
    yield [fourcc(b, at + 4), at + header, at + size];
    at += size;
  }
}

function mp4HasVideo(b: Uint8Array): boolean {
  for (const [type, start, end] of boxes(b, 0, b.length)) {
    if (type !== "moov") continue;
    for (const [moovType, trakStart, trakEnd] of boxes(b, start, end)) {
      if (moovType !== "trak") continue;
      for (const [trakType, mdiaStart, mdiaEnd] of boxes(b, trakStart, trakEnd)) {
        if (trakType !== "mdia") continue;
        for (const [mdiaType, hdlrStart, hdlrEnd] of boxes(b, mdiaStart, mdiaEnd)) {
          // hdlr: version/flags (4), pre_defined (4), handler_type (4)
          if (
            mdiaType === "hdlr" &&
            hdlrEnd - hdlrStart >= 12 &&
            fourcc(b, hdlrStart + 8) === "vide"
          ) {
            return true;
          }
        }
      }
    }
  }
  return false;
}

/** An EBML element id (marker bits kept) or size (marker removed); `null` when it does not fit. */
function ebmlVint(
  b: Uint8Array,
  at: number,
  keepMarker: boolean,
): { value: number; length: number; unknown: boolean } | null {
  const first = b[at];
  if (first === undefined || first === 0) return null;
  const length = Math.clz32(first) - 23; // leading zero bits of the byte, plus one
  if (length > (keepMarker ? 4 : 8) || at + length > b.length) return null;
  let value = keepMarker ? first : first & (0xff >> length);
  let allOnes = (first & (0xff >> length)) === 0xff >> length;
  for (let i = 1; i < length; i++) {
    const byte = b[at + i] ?? 0;
    value = value * 256 + byte;
    if (byte !== 0xff) allOnes = false;
  }
  return { value, length, unknown: !keepMarker && allOnes };
}

/** The child elements of an EBML master between `from` and `to`: `[id, payloadStart, end, unknownSize]`. */
function* ebmlChildren(
  b: Uint8Array,
  from: number,
  to: number,
): Generator<[number, number, number, boolean]> {
  let at = from;
  while (at < to) {
    const id = ebmlVint(b, at, true);
    if (!id) return;
    const size = ebmlVint(b, at + id.length, false);
    if (!size) return;
    const start = at + id.length + size.length;
    const end = size.unknown ? to : start + size.value;
    yield [id.value, start, end, size.unknown];
    if (end > to) return;
    at = end;
  }
}

const EBML_SEGMENT = 0x18538067;
const EBML_TRACKS = 0x1654ae6b;
const EBML_TRACK_ENTRY = 0xae;
const EBML_TRACK_TYPE = 0x83;

function webmHasVideo(b: Uint8Array): boolean {
  for (const [id, start, end] of ebmlChildren(b, 0, b.length)) {
    if (id !== EBML_SEGMENT) continue;
    // the segment may be longer than what we hold (a live recording leaves its size unknown)
    for (const [childId, tracksStart, tracksEnd] of ebmlChildren(
      b,
      start,
      Math.min(end, b.length),
    )) {
      if (childId !== EBML_TRACKS) continue;
      if (tracksEnd > b.length) return false; // the track list itself is cut off
      for (const [entryId, entryStart, entryEnd] of ebmlChildren(b, tracksStart, tracksEnd)) {
        if (entryId !== EBML_TRACK_ENTRY) continue;
        for (const [fieldId, fieldStart, fieldEnd] of ebmlChildren(b, entryStart, entryEnd)) {
          // TrackType 1 = video
          if (fieldId === EBML_TRACK_TYPE && fieldEnd - fieldStart === 1 && b[fieldStart] === 1)
            return true;
        }
      }
    }
  }
  return false;
}

/**
 * Whether the file's own structure declares a video track: a whole `moov` with a `trak` whose handler is
 * `vide` (MP4, MOV), or a whole Matroska `Tracks` element with a TrackType 1 entry (WebM). A file cut off
 * after its header, one with only sound, or one that merely starts like a video, is refused.
 */
export function hasVideoTrack(bytes: Uint8Array, type: PromoMediaType): boolean {
  return type === "video/webm" ? webmHasVideo(bytes) : mp4HasVideo(bytes);
}
