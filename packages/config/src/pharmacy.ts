/**
 * Who runs the pharmacy: the identity block of the storefront footer (igs-pharma#104, backlog C11).
 *
 * Since igs-pharma#259 the owner keeps these details on the back-office's "Pharmacy details" page
 * (`storefront.pharmacy_details`); `PHARMACY_IDENTITY` below is only the starting point the shop shows
 * until the owner saves them, and what it falls back to when they cannot be read.
 *
 * While `isPlaceholder` is `true` every value is a bracketed stand-in and the storefront shows a
 * visible "placeholder, to be replaced" marker next to it. Setting it to `false` is a deliberate
 * act: the test in `pharmacy.test.ts` then refuses any value that is still a stand-in. It means the
 * owner answered and confirmed all of section 1 of igs-pharma#238 (1.1 to 1.7), the values that are
 * already filled in (the pharmacist-titular, the VAT number) included; the launch check
 * (`launch.ts`) keeps the shop closed until then.
 *
 * Nothing here is a secret; it is the public information a Belgian pharmacy site must show.
 */
/** The storefront's languages (the same list as `@igs/i18n`'s routing; config depends on nothing). */
export const PHARMACY_LOCALES = ["nl", "fr", "de", "en"] as const;
export type PharmacyLocale = (typeof PHARMACY_LOCALES)[number];

/** A text the owner writes in each of the shop's languages. */
export type LocalizedText = Readonly<Record<PharmacyLocale, string>>;

/** The days of the week, Monday first (the Belgian week). */
export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/** One opening span on a day, 24-hour "HH:MM" times, `open` before `close`. */
export interface OpeningRange {
  readonly open: string;
  readonly close: string;
}

/**
 * The regular week (igs-pharma#262): for each day its opening spans, in order and not overlapping;
 * none means closed that day. At most `MAX_RANGES_PER_DAY` spans (a lunch break makes two).
 */
export type OpeningWeek = Readonly<Record<Weekday, readonly OpeningRange[]>>;
export const MAX_RANGES_PER_DAY = 2;

export interface PharmacyIdentity {
  /** `true` while any value below is a stand-in. */
  readonly isPlaceholder: boolean;
  /** The shop's name as customers know it. */
  readonly name: string;
  /**
   * The exact legal name of the company that runs the pharmacy (igs-pharma#238 item 1.7), shown
   * next to its VAT number.
   */
  readonly legalName: string;
  readonly address: {
    readonly street: string;
    readonly postalCode: string;
    readonly city: string;
    readonly country: string;
  };
  readonly phone: string;
  readonly email: string;
  /** The pharmacist-titular (titularis), responsible for the pharmacy. */
  readonly pharmacistTitular: string;
  /** The pharmacy's authorisation number from the competent authority. */
  readonly authorisationNumber: string;
  /** The VAT number of the company that runs the pharmacy (milestone 5.1, C11), for example "BE 0123.456.789". */
  readonly vatNumber: string;
  /** The regular opening hours, or `null` while the owner has not entered them (a stand-in). */
  readonly openingWeek: OpeningWeek | null;
  /**
   * An optional note under the opening hours, in each language ("" for none), for example
   * "Closed on public holidays".
   */
  readonly openingNote: LocalizedText;
}

export const PHARMACY_IDENTITY: PharmacyIdentity = {
  isPlaceholder: true,
  name: "IGS-Pharma",
  legalName: "[company legal name]",
  address: {
    street: "[street and number]",
    postalCode: "[postal code]",
    city: "[city]",
    country: "Belgium",
  },
  phone: "[phone number]",
  email: "[e-mail address]",
  pharmacistTitular: "Ikram Laâroussi",
  authorisationNumber: "[authorisation number]",
  vatNumber: "BE 0739.742.487",
  openingWeek: null,
  openingNote: { nl: "", fr: "", de: "", en: "" },
};

/** What the shop shows while the opening hours are not entered yet. */
export const OPENING_HOURS_STAND_IN = "[opening hours]";

const CLOSED: LocalizedText = { nl: "gesloten", fr: "fermé", de: "geschlossen", en: "closed" };

const localeOf = (locale: string): PharmacyLocale =>
  (PHARMACY_LOCALES as readonly string[]).includes(locale) ? (locale as PharmacyLocale) : "nl";

/** The short name of a weekday in `locale` ("ma", "lun.", "Mo.", "Mon"). */
function dayName(day: Weekday, locale: PharmacyLocale): string {
  // 5 January 2026 is a Monday
  const date = new Date(Date.UTC(2026, 0, 5 + WEEKDAYS.indexOf(day)));
  return new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format(date);
}

/** One line of the opening hours as the shop shows it: a day or a run of days, and its hours. */
export interface OpeningHoursLine {
  readonly days: string;
  readonly hours: string;
}

/**
 * The opening hours in `locale` (Dutch for an unknown one): consecutive days with the same hours
 * share a line ("ma – vr", "09:00–12:30, 13:00–18:30"), a closed day says so. Empty while the owner
 * has not entered them.
 */
export function openingHoursLines(identity: PharmacyIdentity, locale: string): OpeningHoursLine[] {
  const week = identity.openingWeek;
  if (!week) return [];
  const lang = localeOf(locale);
  const hoursOf = (day: Weekday) =>
    week[day].length === 0 ? CLOSED[lang] : week[day].map((r) => `${r.open}–${r.close}`).join(", ");
  const lines: OpeningHoursLine[] = [];
  let start = 0;
  for (let i = 1; i <= WEEKDAYS.length; i++) {
    const first = WEEKDAYS[start] as Weekday;
    const here = WEEKDAYS[i];
    if (here !== undefined && hoursOf(here) === hoursOf(first)) continue;
    const last = WEEKDAYS[i - 1] as Weekday;
    const days =
      first === last ? dayName(first, lang) : `${dayName(first, lang)} – ${dayName(last, lang)}`;
    lines.push({ days, hours: hoursOf(first) });
    start = i;
  }
  return lines;
}

/** The note under the opening hours in `locale` (Dutch for an unknown one), "" for none. */
export const openingNoteIn = (identity: PharmacyIdentity, locale: string): string =>
  identity.openingNote[localeOf(locale)];

/**
 * The opening hours in `locale` as one line ("ma – vr 09:00–12:30, 13:00–18:30 · za 09:00–12:30 · zo
 * gesloten", then the note), for the checkout and the app's v1 API; the stand-in until entered.
 */
export function openingHoursIn(identity: PharmacyIdentity, locale: string): string {
  const lines = openingHoursLines(identity, locale);
  if (lines.length === 0) return OPENING_HOURS_STAND_IN;
  const note = openingNoteIn(identity, locale);
  const week = lines.map((l) => `${l.days} ${l.hours}`).join(" · ");
  return note ? `${week} (${note})` : week;
}

/** Whether a value is still a bracketed stand-in. */
export const isStandIn = (value: string): boolean => /^\[.*\]$/.test(value.trim());

/** Every free-text value of the identity, for the placeholder guard. */
export function identityValues(identity: PharmacyIdentity): string[] {
  return [
    identity.name,
    identity.legalName,
    identity.address.street,
    identity.address.postalCode,
    identity.address.city,
    identity.address.country,
    identity.phone,
    identity.email,
    identity.pharmacistTitular,
    identity.authorisationNumber,
    identity.vatNumber,
    identity.openingWeek ? "" : OPENING_HOURS_STAND_IN,
    ...PHARMACY_LOCALES.map((locale) => identity.openingNote[locale]),
  ].filter((value) => value !== "");
}

// ── Validation (igs-pharma#259): what the back-office accepts, the same rules on the form and the command

/** Longest accepted value of each free-text field. */
export const PHARMACY_FIELD_MAX = {
  name: 100,
  legalName: 200,
  street: 200,
  city: 100,
  pharmacistTitular: 200,
  authorisationNumber: 50,
  openingNote: 200,
} as const;

/** The editable fields, as the form and the command name them. */
export const PHARMACY_FIELDS = [
  "name",
  "legalName",
  "street",
  "postalCode",
  "city",
  "phone",
  "email",
  "pharmacistTitular",
  "authorisationNumber",
  "vatNumber",
  "openingWeek",
  ...WEEKDAYS.map((day) => `openingWeek.${day}` as const),
  ...PHARMACY_LOCALES.map((locale) => `openingNote.${locale}` as const),
] as const;
export type PharmacyField = (typeof PHARMACY_FIELDS)[number];

/** What the owner saves: every field, and whether they confirm that all of it is real and final. */
export interface PharmacyDetailsInput {
  readonly name: string;
  readonly legalName: string;
  readonly street: string;
  readonly postalCode: string;
  readonly city: string;
  readonly phone: string;
  readonly email: string;
  readonly pharmacistTitular: string;
  readonly authorisationNumber: string;
  readonly vatNumber: string;
  /** Each day's spans as typed ("" times are refused); every day empty means "not entered yet". */
  readonly openingWeek: Readonly<Record<Weekday, readonly OpeningRange[]>>;
  /** Optional, may be "". */
  readonly openingNote: LocalizedText;
  /** The owner confirms every value is real: the placeholder note goes and the launch check passes. */
  readonly confirmed: boolean;
}

/** A control character or a line/paragraph separator: never part of a one-line public detail. */
const hasControl = (value: string): boolean =>
  [...value].some((ch) => {
    const code = ch.codePointAt(0) ?? 0;
    return code < 0x20 || (code >= 0x7f && code <= 0x9f) || code === 0x2028 || code === 0x2029;
  });
const EMAIL = /^[^\s@<>()[\],;:"]+@[^\s@<>()[\],;:"]+\.[a-z]{2,}$/i;
const PHONE = /^\+?[0-9][0-9 ()./-]{5,23}$/;

/**
 * A Belgian VAT number in its usual written form ("BE 0123.456.789"), or `null` when it is not one:
 * ten digits starting with 0 or 1 (a nine-digit number gets its leading 0), whose last two digits are
 * 97 minus the first eight modulo 97.
 */
export function normalizeBelgianVat(value: string): string | null {
  const compact = value.toUpperCase().replace(/[\s.-]/g, "");
  const match = /^(?:BE)?([01]?\d{9})$/.exec(compact);
  if (!match?.[1]) return null;
  const digits = match[1].padStart(10, "0");
  if (!/^[01]/.test(digits)) return null;
  const base = Number(digits.slice(0, 8));
  const check = Number(digits.slice(8));
  if (97 - (base % 97) !== check) return null;
  return `BE ${digits.slice(0, 4)}.${digits.slice(4, 7)}.${digits.slice(7)}`;
}

export interface PharmacyFieldIssue {
  readonly field: PharmacyField;
  /** `required`, `too_long`, `invalid` (format), `stand_in` (still a stand-in while confirming). */
  readonly code: "required" | "too_long" | "invalid" | "stand_in";
}

/**
 * Checks the owner's input and returns it cleaned (trimmed, the VAT number in its written form, the
 * e-mail lower-cased) or the issues, one per field. A stand-in ("[…]") is accepted for any field while
 * the details are not confirmed, so the owner can fill them in over several visits; once confirmed every
 * field must be real and in format.
 */
export function validatePharmacyDetails(
  input: PharmacyDetailsInput,
):
  | { readonly ok: true; readonly identity: PharmacyIdentity }
  | { readonly ok: false; readonly issues: readonly PharmacyFieldIssue[] } {
  const issues: PharmacyFieldIssue[] = [];
  const clean = (
    field: PharmacyField,
    raw: string,
    max: number,
    format?: (v: string) => string | null,
  ) => {
    const value = raw.trim().replace(/\s+/g, " ");
    if (value === "") {
      issues.push({ field, code: "required" });
      return value;
    }
    if (hasControl(raw)) {
      issues.push({ field, code: "invalid" });
      return value;
    }
    // a stand-in ("[postal code]") may be longer than the real value it stands for
    if (isStandIn(value) && value.length <= 100) {
      if (input.confirmed) issues.push({ field, code: "stand_in" });
      return value;
    }
    if (value.length > max) {
      issues.push({ field, code: "too_long" });
      return value;
    }
    if (!format) return value;
    const formatted = format(value);
    if (formatted === null) issues.push({ field, code: "invalid" });
    return formatted ?? value;
  };
  const M = PHARMACY_FIELD_MAX;
  const identity: PharmacyIdentity = {
    name: clean("name", input.name, M.name),
    legalName: clean("legalName", input.legalName, M.legalName),
    address: {
      street: clean("street", input.street, M.street),
      postalCode: clean("postalCode", input.postalCode, 10, (v) =>
        /^[1-9]\d{3}$/.test(v) ? v : null,
      ),
      city: clean("city", input.city, M.city),
      country: "Belgium",
    },
    phone: clean("phone", input.phone, 25, (v) => (PHONE.test(v) ? v : null)),
    email: clean("email", input.email, 254, (v) => (EMAIL.test(v) ? v.toLowerCase() : null)),
    pharmacistTitular: clean("pharmacistTitular", input.pharmacistTitular, M.pharmacistTitular),
    authorisationNumber: clean(
      "authorisationNumber",
      input.authorisationNumber,
      M.authorisationNumber,
    ),
    vatNumber: clean("vatNumber", input.vatNumber, 20, normalizeBelgianVat),
    openingWeek: cleanWeek(input.openingWeek, input.confirmed, issues),
    openingNote: Object.fromEntries(
      PHARMACY_LOCALES.map((locale) => {
        const raw = input.openingNote[locale];
        // optional: "" is no note
        if (raw.trim() === "") return [locale, ""];
        return [locale, clean(`openingNote.${locale}`, raw, M.openingNote)];
      }),
    ) as Record<PharmacyLocale, string>,
    isPlaceholder: true,
  };
  if (issues.length > 0) return { ok: false, issues };
  // the note goes only when the owner confirms AND nothing is a stand-in (checked above)
  return { ok: true, identity: { ...identity, isPlaceholder: !input.confirmed } };
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * The week cleaned: each day's spans in 24-hour times, `open` before `close`, in order and not
 * overlapping, at most `MAX_RANGES_PER_DAY`; a day that breaks a rule gets an `invalid` issue. A week
 * with no open day is "not entered" (`null`): fine in a draft, `required` once confirmed.
 */
function cleanWeek(
  week: PharmacyDetailsInput["openingWeek"],
  confirmed: boolean,
  issues: PharmacyFieldIssue[],
): OpeningWeek | null {
  const out = {} as Record<Weekday, OpeningRange[]>;
  for (const day of WEEKDAYS) {
    const ranges = (week[day] ?? []).map((r) => ({ open: r.open.trim(), close: r.close.trim() }));
    const valid =
      ranges.length <= MAX_RANGES_PER_DAY &&
      ranges.every(
        (r, i) =>
          TIME.test(r.open) &&
          TIME.test(r.close) &&
          r.open < r.close &&
          (i === 0 || (ranges[i - 1] as OpeningRange).close <= r.open),
      );
    if (!valid) issues.push({ field: `openingWeek.${day}`, code: "invalid" });
    out[day] = ranges;
  }
  if (WEEKDAYS.every((day) => out[day].length === 0)) {
    if (confirmed) issues.push({ field: "openingWeek", code: "required" });
    return null;
  }
  return out;
}

/**
 * Where the EU common logo links to: the pharmacy's own entry on the FAMHP's list of registered
 * online pharmacies (igs-pharma#238 item 2.2). The site's root stands in until the owner sends the
 * link; `isFamhpEntryUrl` refuses it, so the logo cannot show and the launch check stays red (the
 * logo and its link are a pair: never turn one on without the other).
 */
export const EU_COMMON_LOGO_LIST_URL = "https://www.famhp.be";

/** The FAMHP's sites, in its three languages and English (FAGG in Dutch, AFMPS in French). */
const FAMHP_HOSTS = ["famhp.be", "fagg.be", "afmps.be", "fagg-afmps.be"];

/**
 * Whether `url` can be the EU logo's link: https, on a FAMHP site, and a page deeper than the site's
 * root (the root is the stand-in, never an entry on the list).
 */
export function isFamhpEntryUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  const onFamhp = FAMHP_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  const deeper = parsed.pathname.replace(/\/+$/, "") !== "" || parsed.search !== "";
  return parsed.protocol === "https:" && onFamhp && deeper;
}
