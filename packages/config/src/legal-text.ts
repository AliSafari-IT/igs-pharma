import { PHARMACY_LOCALES, type PharmacyIdentity, type PharmacyLocale } from "./pharmacy";

/**
 * The shop's legal texts (terms, privacy, cookies): what a version holds and the rules its text
 * follows. Pure (no database), so the back-office's editor checks the same rules in the browser as
 * the commands of `@igs/module-pharmacy` on the server (like `validatePharmacyDetails`).
 *
 * A text is written in a small Markdown subset (rendered by `RichText` in `@igs/ui`): `## heading`,
 * `### subheading`, paragraphs, `- ` and `1. ` lists, `| tables |`, `**bold**` and
 * `[links](https://…)`. Placeholders such as `{{legalName}}` are replaced by the pharmacy's details
 * when the page is shown, so a change on the "Pharmacy details" page reaches every legal text at once.
 */

export const LEGAL_DOCUMENTS = ["terms", "privacy", "cookies"] as const;
export type LegalDocument = (typeof LEGAL_DOCUMENTS)[number];

export const isLegalDocument = (value: string): value is LegalDocument =>
  (LEGAL_DOCUMENTS as readonly string[]).includes(value);

export const LEGAL_LOCALES = PHARMACY_LOCALES;
export type LegalLocale = PharmacyLocale;

export type LegalVersionStatus = "draft" | "published" | "superseded";

export type LegalBodies = Readonly<Record<LegalLocale, string>>;

/** The longest text one language of one version may hold. */
export const LEGAL_BODY_MAX = 100_000;
export const LEGAL_CHANGE_NOTE_MAX = 500;

/** The placeholders a text may use, and what each becomes. */
export const LEGAL_PLACEHOLDERS = {
  name: "Shop name",
  legalName: "Company legal name",
  address: "Full address",
  phone: "Phone",
  email: "E-mail",
  vatNumber: "VAT number",
  pharmacistTitular: "Pharmacist-titular",
  authorisationNumber: "Authorisation number",
} as const;
export type LegalPlaceholder = keyof typeof LEGAL_PLACEHOLDERS;

const COUNTRY: Readonly<Record<LegalLocale, string>> = {
  nl: "België",
  fr: "Belgique",
  de: "Belgien",
  en: "Belgium",
};

/** Each placeholder's value for this pharmacy, in one language. */
export function placeholderValues(
  identity: PharmacyIdentity,
  locale: LegalLocale,
): Record<LegalPlaceholder, string> {
  const { address } = identity;
  return {
    name: identity.name,
    legalName: identity.legalName,
    address: `${address.street}, ${address.postalCode} ${address.city}, ${COUNTRY[locale]}`,
    phone: identity.phone,
    email: identity.email,
    vatNumber: identity.vatNumber,
    pharmacistTitular: identity.pharmacistTitular,
    authorisationNumber: identity.authorisationNumber,
  };
}

const PLACEHOLDER = /\{\{\s*([A-Za-z]+)\s*\}\}/g;

/** The text with every known placeholder replaced; an unknown one is left as written. */
export function fillPlaceholders(
  body: string,
  identity: PharmacyIdentity,
  locale: LegalLocale,
): string {
  const values = placeholderValues(identity, locale);
  return body.replace(PLACEHOLDER, (whole, name: string) =>
    Object.hasOwn(values, name) ? values[name as LegalPlaceholder] : whole,
  );
}

/** What may follow `](` in a link: a site path, an https link, an e-mail address or a phone number. */
export const isSafeLegalHref = (href: string): boolean =>
  /^(\/(?!\/)[^\s]*|#[\w-]+|https:\/\/[^\s]+|mailto:[^\s@]+@[^\s@]+|tel:\+?[\d\s]+)$/.test(href);

export type LegalTextIssue = "required" | "too_long" | "unknown_placeholder" | "unsafe_link";

/**
 * The first problem in one language's text, or `undefined` when it may be saved. `required` only
 * applies when publishing (a draft may leave a language empty).
 */
export function legalTextIssue(
  body: string,
  options: { readonly publishing: boolean },
): LegalTextIssue | undefined {
  if (body.length > LEGAL_BODY_MAX) return "too_long";
  if (options.publishing && body.trim() === "") return "required";
  for (const match of body.matchAll(PLACEHOLDER)) {
    if (!Object.hasOwn(LEGAL_PLACEHOLDERS, match[1] ?? "")) return "unknown_placeholder";
  }
  // a placeholder may stand in a link (`mailto:{{email}}`): check the link as it will be shown
  const sample = body.replace(PLACEHOLDER, (_, name: string) =>
    name === "email" ? "name@example.be" : "0",
  );
  for (const match of sample.matchAll(/\]\(([^)]*)\)/g)) {
    if (!isSafeLegalHref((match[1] ?? "").trim())) return "unsafe_link";
  }
  return undefined;
}

/** Each language's problem, for the languages that have one. */
export function legalBodiesIssues(
  bodies: LegalBodies,
  options: { readonly publishing: boolean },
): Partial<Record<LegalLocale, LegalTextIssue>> {
  const issues: Partial<Record<LegalLocale, LegalTextIssue>> = {};
  for (const locale of LEGAL_LOCALES) {
    const issue = legalTextIssue(bodies[locale], options);
    if (issue) issues[locale] = issue;
  }
  return issues;
}
