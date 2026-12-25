/**
 * The pure rules of the back-office e-mail centre (igs-pharma#298): template categories, limits,
 * validation, the Dutch fallback and the ONE branded layout every template is sent in. No database,
 * no clock, no I/O: the back-office preview and the worker render through the same function, so what
 * the owner sees is what the customer gets.
 *
 * The rules and the layout are shared with the other ASafariM apps in `@asafarim/email-templates`.
 * This file is IGS-Pharma's side of it: its languages, its automatic mails (`IGS_EMAIL_CATALOG`, from
 * `email-system.ts`), and its brand (the pharmacy's name and details, the webshop's paths, the word
 * "Apotheek" in the band). It keeps the names and signatures the rest of the code uses.
 */
import {
  type SystemEmailSpec as CatalogEmailSpec,
  type EmailBrand,
  type EmailLayoutCopyOverride,
  defineEmailCatalog,
  escapeHtml,
  isValidEmailLink,
  renderEmail as renderBrandedEmail,
  resolveEmailText as resolveCatalogText,
  validateEmailTemplate as validateCatalogTemplate,
} from "@asafarim/email-templates";

import type { EmailLook } from "./email-look";
import {
  type EmailVariable,
  type EmailVariables,
  LINK_VARIABLES,
  SYSTEM_EMAILS,
  SYSTEM_EMAIL_KEYS,
  SYSTEM_EMAIL_TEXTS,
  type SystemEmailKey,
} from "./email-system";

export { escapeHtml };

export const EMAIL_LOCALES = ["nl", "fr", "de", "en"] as const;
export type EmailLocale = (typeof EMAIL_LOCALES)[number];
/** Every missing translation falls back to Dutch, field by field; its subject and body are required. */
export const EMAIL_FALLBACK_LOCALE: EmailLocale = "nl";

/**
 * - `system`: sent automatically when something happens (the welcome mail); never sent by hand;
 * - `service`: a service notice (new opening hours, the shop opens): every chosen customer;
 * - `promotional`, `newsletter`: commercial mails; only customers whose CURRENT `marketing_email`
 *   consent is granted, checked when queued and again when sent.
 */
export const EMAIL_CATEGORIES = ["system", "service", "promotional", "newsletter"] as const;
export type EmailCategory = (typeof EMAIL_CATEGORIES)[number];

/** The categories that need the customer's `marketing_email` consent. */
export const MARKETING_CATEGORIES: readonly EmailCategory[] = ["promotional", "newsletter"];
export const needsMarketingConsent = (category: EmailCategory): boolean =>
  MARKETING_CATEGORIES.includes(category);

export {
  EMAIL_VARIABLES,
  LINK_VARIABLES,
  SAMPLE_EMAIL_VARIABLES,
  SYSTEM_EMAILS,
  SYSTEM_EMAIL_GROUPS,
  SYSTEM_EMAIL_KEYS,
  SYSTEM_EMAIL_TEXTS,
  WELCOME_TEXTS,
  formatEmailAmount,
  isSystemEmailKey,
  type EmailVariable,
  type EmailVariables,
  type SystemEmailGroup,
  type SystemEmailKey,
  type SystemEmailSpec,
} from "./email-system";

/**
 * Who a campaign goes to:
 * - `addresses`: one or more customers, by e-mail address (unknown addresses are reported, not mailed);
 * - `all_customers`: every active customer (for a marketing template: the opted-in ones only).
 */
export const EMAIL_AUDIENCES = ["addresses", "all_customers"] as const;
export type EmailAudience = (typeof EMAIL_AUDIENCES)[number];

export const EMAIL_LIMITS = {
  name: 120,
  subject: 150,
  preheader: 150,
  heading: 150,
  body: 5000,
  buttonText: 40,
  buttonUrl: 500,
  /** Addresses in one "send to these customers" list. */
  addresses: 500,
} as const;

export interface EmailLocaleText {
  readonly subject: string;
  /** The grey line an inbox shows after the subject; never shown in the mail itself. */
  readonly preheader: string;
  readonly heading: string;
  /**
   * The message. A blank line starts a new paragraph; lines starting with `- ` make a list;
   * `**bold**`; `[label](https://…)` or `[label](/path)` for a link. `{{name}}` is the customer's name.
   */
  readonly body: string;
  readonly buttonText: string;
  /** `https://…`, or a webshop path (`/nl/search`) resolved against the shop's address; "" for none. */
  readonly buttonUrl: string;
}

export type EmailTexts = Record<EmailLocale, EmailLocaleText>;

export const emptyEmailText = (): EmailLocaleText => ({
  subject: "",
  preheader: "",
  heading: "",
  body: "",
  buttonText: "",
  buttonUrl: "",
});

export const emptyEmailTexts = (): EmailTexts =>
  Object.fromEntries(EMAIL_LOCALES.map((l) => [l, emptyEmailText()])) as EmailTexts;

export const isEmailLocale = (value: string): value is EmailLocale =>
  (EMAIL_LOCALES as readonly string[]).includes(value);

export const isEmailCategory = (value: string): value is EmailCategory =>
  (EMAIL_CATEGORIES as readonly string[]).includes(value);

/** An `https://` link (any host) or a site path; never `javascript:`, `//host` or a bare word. */
export { isValidEmailLink };

/**
 * - `placeholder_missing`: an automatic mail lost a value it cannot go without (`{{code}}`, `{{link}}`,
 *   `{{reference}}`…), in that language's message (or, for a link, its button);
 * - `secret_in_subject`: a code or a link in the subject, where a lock screen shows it.
 */
export type EmailIssueCode =
  | "required"
  | "too_long"
  | "invalid_link"
  | "link_needed"
  | "placeholder_missing"
  | "secret_in_subject";

export interface EmailIssue {
  /** `name`, or `<field>.<locale>` (`subject.nl`, `buttonUrl.fr`). */
  readonly path: string;
  readonly code: EmailIssueCode;
}

/**
 * IGS-Pharma's catalogue for the shared package: the four languages with Dutch as the fallback, the
 * values its mails hold (a code and the links are secrets: never in a subject), and every automatic
 * mail with its starter words. Built once, at import; a mistake in `email-system.ts` fails here.
 */
export const IGS_EMAIL_CATALOG = defineEmailCatalog<SystemEmailKey, CatalogVariable>({
  locales: EMAIL_LOCALES,
  fallbackLocale: EMAIL_FALLBACK_LOCALE,
  variables: {
    code: { display: "code", secret: true },
    link: { link: true, secret: true },
    reference: {},
    amount: {},
    tracking_link: { link: true, secret: true },
  },
  system: catalogSystemEmails(),
});

type CatalogVariable = Exclude<EmailVariable, "name">;

function catalogSystemEmails(): Record<SystemEmailKey, CatalogEmailSpec<CatalogVariable>> {
  const out = {} as Record<SystemEmailKey, CatalogEmailSpec<CatalogVariable>>;
  for (const key of SYSTEM_EMAIL_KEYS) {
    const { reason, ...spec } = SYSTEM_EMAILS[key];
    out[key] = { ...spec, ...(reason ? { reason } : {}), texts: SYSTEM_EMAIL_TEXTS[key] };
  }
  return out;
}

/**
 * The problems of a template as the owner typed it; empty when it may be saved. An automatic mail
 * (`systemKey`) may use its link values as the button link, and must keep its required values.
 */
export function validateEmailTemplate(input: {
  readonly name: string;
  readonly texts: EmailTexts;
  readonly systemKey?: SystemEmailKey | null | undefined;
}): EmailIssue[] {
  // the shared rules only add `not_allowed` for fields this module checks itself (category, logo)
  return validateCatalogTemplate(IGS_EMAIL_CATALOG, input) as EmailIssue[];
}

/** The text of one language, each empty field taken from Dutch. */
export const resolveEmailText = (texts: EmailTexts, locale: string): EmailLocaleText =>
  resolveCatalogText(IGS_EMAIL_CATALOG, texts, locale);

/** The pharmacy's details for the footer; placeholders (`[city]`) are left out by the renderer. */
export interface EmailFooter {
  readonly shopName: string;
  readonly street?: string;
  readonly postalCode?: string;
  readonly city?: string;
  readonly phone?: string;
  readonly email?: string;
  readonly vatNumber?: string;
}

export interface RenderEmailInput {
  readonly category: EmailCategory;
  readonly locale: string;
  readonly texts: EmailTexts;
  /** The customer's name; "" when unknown (the greeting then has no name). */
  readonly name: string;
  readonly footer: EmailFooter;
  /** The webshop's origin (`https://igs-pharma.be`); paths and the footer links resolve against it. */
  readonly shopUrl?: string | undefined;
  /** The values of an automatic mail (`{{reference}}`, `{{code}}`…); `{{name}}` is `name`. */
  readonly variables?: EmailVariables | undefined;
  /**
   * The logo in the top right corner: `cid:…` in a sent mail (the worker attaches the image), a
   * `data:` URL in the preview. Without it the band shows the word "Pharmacy" there instead.
   */
  readonly logoSrc?: string | undefined;
  /** The logo picture's own size in pixels, to keep its shape; without it the logo is square. */
  readonly logoNatural?: { readonly width: number; readonly height: number } | undefined;
  /** The tone badge, the logo's size, or no logo at all; the default look when left out. */
  readonly look?: EmailLook | undefined;
  /** Why the person gets it (footer): `account` (the default), or `address` (no account needed). */
  readonly reason?: "account" | "address" | undefined;
}

export interface RenderedEmail {
  readonly subject: string;
  readonly preheader: string;
  readonly text: string;
  readonly html: string;
}

/** The word at the right of the band when there is no logo image. */
const BAND_LABEL = { nl: "Apotheek", fr: "Pharmacie", de: "Apotheke", en: "Pharmacy" } as const;

/** The webshop's own words in the footer, over the shared layout's. */
const SHOP_COPY: Readonly<Record<EmailLocale, EmailLayoutCopyOverride>> = {
  nl: { visit: "Naar de webwinkel" },
  fr: { visit: "Vers la boutique" },
  de: { visit: "Zum Webshop" },
  en: { visit: "Visit the webshop" },
};

/** A footer value worth printing: not empty, not a `[stand-in]`. */
const real = (value: string | undefined): string | undefined => {
  const v = (value ?? "").replace(/[\r\n]+/g, " ").trim();
  return v === "" || /\[[^\]]*\]/.test(v) ? undefined : v;
};

/**
 * The subject, plain text and HTML of one mail in the IGS-Pharma layout: a navy band with the name and
 * the logo, the heading, the message, one button, and a footer with the pharmacy's details, why the
 * customer gets it and, for a commercial mail, the way to unsubscribe.
 */
export function renderEmail(input: RenderEmailInput): RenderedEmail {
  const f = input.footer;
  const footer: Record<string, string> = {};
  for (const key of ["street", "postalCode", "city", "phone", "email", "vatNumber"] as const) {
    const value = f[key];
    if (value !== undefined) footer[key] = value;
  }
  const brand: EmailBrand = {
    name: real(f.shopName) ?? "IGS-Pharma",
    ...(input.shopUrl ? { homeUrl: input.shopUrl } : {}),
    localePaths: true,
    preferencesPath: "/account/privacy",
    bandLabel: BAND_LABEL,
    footer,
    copy: SHOP_COPY,
  };
  return renderBrandedEmail({
    catalog: IGS_EMAIL_CATALOG,
    brand,
    category: input.category,
    locale: input.locale,
    texts: input.texts,
    name: input.name,
    variables: input.variables ?? {},
    // a button may point at any link value the mail was given (`{{link}}`, `{{tracking_link}}`)
    linkVariables: LINK_VARIABLES,
    ...(input.logoSrc ? { logoSrc: input.logoSrc } : {}),
    ...(input.logoNatural ? { logoNatural: input.logoNatural } : {}),
    ...(input.look ? { look: input.look } : {}),
    ...(input.reason ? { reason: input.reason } : {}),
  });
}
