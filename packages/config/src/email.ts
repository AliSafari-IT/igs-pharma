/**
 * The pure rules of the back-office e-mail centre (igs-pharma#298): template categories, limits,
 * validation, the Dutch fallback and the ONE branded layout every template is sent in. No database,
 * no clock, no I/O: the back-office preview and the worker render through the same function, so what
 * the owner sees is what the customer gets.
 */

import {
  DEFAULT_EMAIL_LOOK,
  EMAIL_NOTE_NEUTRAL,
  EMAIL_TONE_LABELS,
  EMAIL_TONE_STYLES,
  type EmailLook,
  emailLogoBox,
} from "./email-look";
import {
  EMAIL_VARIABLES,
  type EmailVariable,
  type EmailVariables,
  LINK_VARIABLES,
  SYSTEM_EMAILS,
  type SystemEmailKey,
} from "./email-system";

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
export function isValidEmailLink(value: string): boolean {
  if (value.length === 0 || value.length > EMAIL_LIMITS.buttonUrl) return false;
  if (/[\s<>"'`]/.test(value)) return false;
  if (value.startsWith("/")) return !value.startsWith("//") && !value.startsWith("/\\");
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname.length > 0;
  } catch {
    return false;
  }
}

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

const placeholder = (variable: EmailVariable): string => `{{${variable}}}`;

/** The link variable a button link stands for (`{{link}}`), when it is exactly one. */
function linkVariableOf(buttonUrl: string): EmailVariable | null {
  const value = buttonUrl.trim();
  return LINK_VARIABLES.find((v) => value === placeholder(v)) ?? null;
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
  const spec = input.systemKey ? SYSTEM_EMAILS[input.systemKey] : null;
  const linkAllowed = (value: string): boolean => {
    const variable = linkVariableOf(value);
    return variable !== null && spec !== null && spec.variables.includes(variable);
  };
  const issues: EmailIssue[] = [];
  const name = input.name.trim();
  if (name.length === 0) issues.push({ path: "name", code: "required" });
  else if (name.length > EMAIL_LIMITS.name) issues.push({ path: "name", code: "too_long" });
  for (const locale of EMAIL_LOCALES) {
    const text = input.texts[locale];
    for (const field of ["subject", "preheader", "heading", "body", "buttonText"] as const) {
      if (text[field].length > EMAIL_LIMITS[field]) {
        issues.push({ path: `${field}.${locale}`, code: "too_long" });
      }
    }
    const url = text.buttonUrl.trim();
    if (url !== "" && !isValidEmailLink(url) && !linkAllowed(url)) {
      issues.push({ path: `buttonUrl.${locale}`, code: "invalid_link" });
    }
    if (/\{\{(code|link|tracking_link)\}\}/.test(text.subject)) {
      issues.push({ path: `subject.${locale}`, code: "secret_in_subject" });
    }
  }
  const nl = input.texts[EMAIL_FALLBACK_LOCALE];
  if (nl.subject.trim() === "") issues.push({ path: "subject.nl", code: "required" });
  if (nl.body.trim() === "") issues.push({ path: "body.nl", code: "required" });
  // a button needs somewhere to go: the label of a language, or Dutch's when it has none
  for (const locale of EMAIL_LOCALES) {
    const resolved = resolveEmailText(input.texts, locale);
    if (resolved.buttonText.trim() !== "" && resolved.buttonUrl.trim() === "") {
      issues.push({ path: `buttonUrl.${locale}`, code: "link_needed" });
    }
  }
  // what an automatic mail can never go without, in Dutch and in each language with its own message
  for (const locale of EMAIL_LOCALES) {
    if (!spec || (locale !== EMAIL_FALLBACK_LOCALE && input.texts[locale].body.trim() === "")) {
      continue;
    }
    const resolved = resolveEmailText(input.texts, locale);
    for (const variable of spec.required) {
      const inBody = resolved.body.includes(placeholder(variable));
      const asButton =
        resolved.buttonText !== "" && linkVariableOf(resolved.buttonUrl) === variable;
      if (!inBody && !asButton) {
        issues.push({ path: `body.${locale}`, code: "placeholder_missing" });
        break;
      }
    }
  }
  return issues;
}

/** The text of one language, each empty field taken from Dutch. */
export function resolveEmailText(texts: EmailTexts, locale: string): EmailLocaleText {
  const nl = texts[EMAIL_FALLBACK_LOCALE];
  const own = isEmailLocale(locale) ? texts[locale] : nl;
  const pick = (field: keyof EmailLocaleText) =>
    own[field].trim() !== "" ? own[field].trim() : nl[field].trim();
  return {
    subject: pick("subject"),
    preheader: pick("preheader"),
    heading: pick("heading"),
    body: own.body.trim() !== "" ? own.body : nl.body,
    buttonText: pick("buttonText"),
    buttonUrl: pick("buttonUrl"),
  };
}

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

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
export const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);

const oneLine = (value: string): string => value.replace(/[\r\n]+/g, " ").trim();

/** The value of each placeholder, on one line; `{{name}}` is the person's name. */
type Values = Readonly<Record<EmailVariable, string>>;

function valuesOf(name: string, variables: EmailVariables | undefined): Values {
  const out = {} as Record<EmailVariable, string>;
  for (const variable of EMAIL_VARIABLES) out[variable] = oneLine(variables?.[variable] ?? "");
  out.name = name;
  return out;
}

/** Puts the values in, and tidies a greeting left without a name (`Dag ,` → `Dag,`). */
function personalise(value: string, values: Values): string {
  let out = value;
  for (const variable of EMAIL_VARIABLES)
    out = out.replaceAll(placeholder(variable), values[variable]);
  return out.replace(/ +([,!.?])/g, "$1").replace(/ {2,}/g, " ");
}

/** A link the shop made (a reset link, a tracking page): http(s), no spaces or markup. */
function trustedLink(value: string): string | null {
  return /^https?:\/\/[^\s<>"'`]+$/.test(value) && value.length <= 2000 ? value : null;
}

/** A link target for the mail: absolute https as is, a path against the shop; `null` when neither. */
function resolveLink(target: string, shopUrl: string | undefined): string | null {
  if (!isValidEmailLink(target)) return null;
  if (!target.startsWith("/")) return target;
  if (!shopUrl) return null;
  try {
    return new URL(target, new URL(shopUrl).origin).toString();
  } catch {
    return null;
  }
}

/** The webshop language path a footer link points to (`/nl/account/privacy`). */
function shopPath(shopUrl: string | undefined, locale: EmailLocale, path: string): string | null {
  return resolveLink(`/${locale}${path}`, shopUrl);
}

type Block =
  | { readonly kind: "p"; readonly lines: readonly string[] }
  | { readonly kind: "ul"; readonly items: readonly string[] }
  /** Lines starting with `> `: a note in a tinted box (the tone's colour). */
  | { readonly kind: "note"; readonly lines: readonly string[] }
  /** `{{code}}` on a paragraph of its own: the code, shown large. */
  | { readonly kind: "code" };

/** Splits the body into paragraphs and lists. */
function blocks(body: string): Block[] {
  const out: Block[] = [];
  for (const chunk of body.replace(/\r\n?/g, "\n").split(/\n\s*\n/)) {
    const lines = chunk
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l !== "");
    if (lines.length === 0) continue;
    if (lines.length === 1 && lines[0] === placeholder("code")) {
      out.push({ kind: "code" });
      continue;
    }
    // consecutive lines of one kind make one block: a paragraph, a list or a note
    let kind: "p" | "ul" | "note" | null = null;
    let current: string[] = [];
    const flush = () => {
      if (kind === "ul") out.push({ kind, items: current });
      else if (kind !== null && current.length > 0) out.push({ kind, lines: current });
      kind = null;
      current = [];
    };
    for (const line of lines) {
      const next = /^[-*•] +/.test(line) ? "ul" : /^> ?/.test(line) ? "note" : "p";
      if (next !== kind) flush();
      kind = next;
      current.push(
        next === "ul"
          ? line.replace(/^[-*•] +/, "")
          : next === "note"
            ? line.replace(/^> ?/, "")
            : line,
      );
    }
    flush();
  }
  return out;
}

/** Inline markup to HTML: escaped first, then `**bold**` and `[label](link)`. */
function inlineHtml(line: string, shopUrl: string | undefined): string {
  let html = escapeHtml(line);
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong style="color:#15212b;">$1</strong>');
  html = html.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label: string, target: string) => {
    // the target was escaped with the rest: undo it for the check, escape it again for the attribute
    const raw = target.replaceAll("&amp;", "&");
    const href = resolveLink(raw, shopUrl);
    return href
      ? `<a href="${escapeHtml(href)}" style="color:#0f4c6e;text-decoration:underline;">${label}</a>`
      : label;
  });
  return html;
}

/** Inline markup to plain text: `**x**` → `x`, `[label](link)` → `label (link)`. */
function inlineText(line: string, shopUrl: string | undefined): string {
  return line
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label: string, target: string) => {
      const href = resolveLink(target, shopUrl);
      return href ? `${label} (${href})` : label;
    });
}

const FOOTER_COPY: Record<
  EmailLocale,
  {
    readonly account: (shop: string) => string;
    readonly address: (shop: string) => string;
    readonly marketing: (shop: string) => string;
    readonly preferences: string;
    readonly visit: string;
    readonly vat: string;
  }
> = {
  nl: {
    account: (shop) => `U ontvangt deze e-mail omdat u een account heeft bij ${shop}.`,
    address: (shop) => `U ontvangt deze e-mail omdat dit e-mailadres werd opgegeven bij ${shop}.`,
    marketing: (shop) =>
      `U ontvangt deze e-mail omdat u heeft gekozen voor nieuws en aanbiedingen van ${shop}.`,
    preferences: "E-mailvoorkeuren wijzigen of uitschrijven",
    visit: "Naar de webwinkel",
    vat: "Btw",
  },
  fr: {
    account: (shop) => `Vous recevez cet e-mail parce que vous avez un compte chez ${shop}.`,
    address: (shop) =>
      `Vous recevez cet e-mail parce que cette adresse a été indiquée chez ${shop}.`,
    marketing: (shop) =>
      `Vous recevez cet e-mail parce que vous avez choisi de recevoir les nouvelles et offres de ${shop}.`,
    preferences: "Modifier vos préférences ou vous désinscrire",
    visit: "Vers la boutique",
    vat: "TVA",
  },
  de: {
    account: (shop) => `Sie erhalten diese E-Mail, weil Sie ein Konto bei ${shop} haben.`,
    address: (shop) => `Sie erhalten diese E-Mail, weil diese Adresse bei ${shop} angegeben wurde.`,
    marketing: (shop) =>
      `Sie erhalten diese E-Mail, weil Sie Neuigkeiten und Angebote von ${shop} erhalten möchten.`,
    preferences: "E-Mail-Einstellungen ändern oder abmelden",
    visit: "Zum Webshop",
    vat: "MwSt.",
  },
  en: {
    account: (shop) => `You receive this e-mail because you have an account with ${shop}.`,
    address: (shop) => `You receive this e-mail because this address was given to ${shop}.`,
    marketing: (shop) =>
      `You receive this e-mail because you chose to receive news and offers from ${shop}.`,
    preferences: "Change your e-mail preferences or unsubscribe",
    visit: "Visit the webshop",
    vat: "VAT",
  },
};

/** A footer value worth printing: not empty, not a `[stand-in]`. */
const real = (value: string | undefined): string | null => {
  const v = oneLine(value ?? "");
  return v === "" || /\[[^\]]*\]/.test(v) ? null : v;
};

// The brand, inlined: a mail client reads no stylesheet (tokens.css: primary, accent, text, surface).
const NAVY = "#0f4c6e";
const AMBER = "#f59e0b";
const INK = "#15212b";
const MUTED = "#4b5b69";
const SURFACE = "#f4f7fa";
const LINE = "#dde5ec";

/**
 * The heading, with the tone's round badge at its right (the badge alone when there is no heading).
 * A table, so the badge stays beside the words in every client; the badge is a fixed-size cell with
 * one character, readable by a screen reader through its label.
 */
function headingHtml(
  heading: string,
  tone: (typeof EMAIL_TONE_STYLES)[keyof typeof EMAIL_TONE_STYLES] | null,
  label: string,
): string {
  const h1 = heading
    ? `<h1 style="margin:0;font-size:26px;line-height:1.25;font-weight:bold;color:${NAVY};">${escapeHtml(heading)}</h1>`
    : "";
  if (!tone) return h1 ? h1.replace("margin:0;", "margin:0 0 20px;") : "";
  const font = tone.serif
    ? "Georgia,'Times New Roman',serif;font-style:italic"
    : "Arial,Helvetica,sans-serif";
  const badge = `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="right"><tr><td role="img" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}" width="44" height="44" align="center" valign="middle" bgcolor="${tone.color}" style="width:44px;height:44px;border-radius:22px;background:${tone.color};color:${tone.ink};font-family:${font};font-size:24px;line-height:44px;font-weight:bold;text-align:center;mso-line-height-rule:exactly;">${tone.glyph}</td></tr></table>`;
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 20px;"><tr><td valign="middle">${h1}</td><td valign="middle" align="right" width="60" style="width:60px;padding-left:16px;">${badge}</td></tr></table>`;
}

/**
 * The subject, plain text and HTML of one mail in the IGS-Pharma layout: a navy band with the name and the logo,
 * the heading, the message, one button, and a footer with the pharmacy's details, why the customer
 * gets it and, for a commercial mail, the way to unsubscribe. Table-based with inline styles (the
 * only layout every mail client renders), 600 px wide, fluid below.
 */
export function renderEmail(input: RenderEmailInput): RenderedEmail {
  const locale: EmailLocale = isEmailLocale(input.locale) ? input.locale : EMAIL_FALLBACK_LOCALE;
  const text = resolveEmailText(input.texts, locale);
  const name = oneLine(input.name);
  const values = valuesOf(name, input.variables);
  const shopName = real(input.footer.shopName) ?? "IGS-Pharma";
  const copy = FOOTER_COPY[locale];
  const marketing = needsMarketingConsent(input.category);

  const subject = oneLine(personalise(text.subject, values)).slice(0, EMAIL_LIMITS.subject);
  const preheader = oneLine(personalise(text.preheader, values));
  const heading = oneLine(personalise(text.heading, values));
  // the blocks are found first, so a value can never make a list or a code line of its own
  const body = blocks(text.body).map((block): Block => {
    if (block.kind === "p")
      return { kind: "p", lines: block.lines.map((l) => personalise(l, values)) };
    if (block.kind === "ul")
      return { kind: "ul", items: block.items.map((i) => personalise(i, values)) };
    if (block.kind === "note")
      return { kind: "note", lines: block.lines.map((l) => personalise(l, values)) };
    return block;
  });
  const look = input.look ?? DEFAULT_EMAIL_LOOK;
  const tone = look.tone === "none" ? null : EMAIL_TONE_STYLES[look.tone];
  const toneLabel = look.tone === "none" ? "" : EMAIL_TONE_LABELS[locale][look.tone];
  const note = tone ?? EMAIL_NOTE_NEUTRAL;
  const logoSrc = look.logoMode === "none" ? undefined : input.logoSrc;
  const logoBox = emailLogoBox(look.logoSize, input.logoNatural);
  const code = values.code;
  // a button to a link the shop made (`{{link}}`) is left out when the mail has none
  const linkVariable = linkVariableOf(text.buttonUrl);
  const buttonHref =
    text.buttonText === ""
      ? null
      : linkVariable
        ? trustedLink(values[linkVariable])
        : resolveLink(personalise(text.buttonUrl, values), input.shopUrl);
  const button = buttonHref
    ? { label: oneLine(personalise(text.buttonText, values)), href: buttonHref }
    : null;
  const shopHome = input.shopUrl ? resolveLink(`/${locale}`, input.shopUrl) : null;
  const preferences = marketing ? shopPath(input.shopUrl, locale, "/account/privacy") : null;

  const address = [
    real(input.footer.street),
    [real(input.footer.postalCode), real(input.footer.city)].filter(Boolean).join(" ") || null,
  ].filter((v): v is string => !!v);
  const contact = [real(input.footer.phone), real(input.footer.email)].filter(
    (v): v is string => !!v,
  );
  const vat = real(input.footer.vatNumber);
  const reason = marketing
    ? copy.marketing(shopName)
    : input.reason === "address"
      ? copy.address(shopName)
      : copy.account(shopName);

  // ---- plain text
  const textLines: string[] = [];
  if (heading) textLines.push(heading, "");
  for (const block of body) {
    if (block.kind === "p")
      textLines.push(block.lines.map((l) => inlineText(l, input.shopUrl)).join("\n"), "");
    else if (block.kind === "ul")
      textLines.push(...block.items.map((i) => `• ${inlineText(i, input.shopUrl)}`), "");
    else if (block.kind === "note")
      textLines.push(...block.lines.map((l) => `| ${inlineText(l, input.shopUrl)}`), "");
    else textLines.push(`    ${code}`, "");
  }
  if (button) textLines.push(`${button.label}: ${button.href}`, "");
  textLines.push("—", shopName);
  if (address.length > 0) textLines.push(address.join(", "));
  if (contact.length > 0) textLines.push(contact.join(" · "));
  if (vat) textLines.push(`${copy.vat} ${vat}`);
  textLines.push("", reason);
  if (preferences) textLines.push(`${copy.preferences}: ${preferences}`);
  textLines.push("");
  const plain = textLines.join("\n");

  // ---- HTML
  const para = (inner: string) =>
    `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:${INK};">${inner}</p>`;
  const bodyHtml = body
    .map((block) =>
      block.kind === "code"
        ? `<p style="margin:4px 0 20px;"><span style="display:inline-block;padding:12px 20px;border-radius:12px;background:${SURFACE};border:1px solid ${LINE};font-family:'Courier New',Courier,monospace;font-size:30px;font-weight:bold;letter-spacing:8px;color:${NAVY};">${escapeHtml(code)}</span></p>`
        : block.kind === "p"
          ? para(block.lines.map((l) => inlineHtml(l, input.shopUrl)).join("<br>"))
          : block.kind === "note"
            ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:4px 0 20px;"><tr><td bgcolor="${note.soft}" style="background:${note.soft};border-left:4px solid ${note.color};border-radius:8px;padding:14px 16px;font-size:16px;line-height:1.6;color:${INK};">${block.lines.map((l) => inlineHtml(l, input.shopUrl)).join("<br>")}</td></tr></table>`
            : [
                '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 16px;">',
                ...block.items.map(
                  (item) =>
                    `<tr><td valign="top" width="28" style="padding:4px 0;"><span style="display:inline-block;width:20px;height:20px;line-height:20px;border-radius:10px;background:${NAVY};color:#ffffff;font-size:12px;font-weight:bold;text-align:center;">&#10003;</span></td><td style="padding:4px 0 4px 8px;font-size:16px;line-height:1.5;color:${INK};">${inlineHtml(item, input.shopUrl)}</td></tr>`,
                ),
                "</table>",
              ].join(""),
    )
    .join("\n");

  const buttonHtml = button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 8px;"><tr><td align="center" bgcolor="${NAVY}" style="border-radius:999px;background:${NAVY};"><a href="${escapeHtml(button.href)}" style="display:inline-block;padding:14px 28px;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:999px;">${escapeHtml(button.label)}</a></td></tr></table>`
    : "";

  const footerLines = [
    `<strong style="color:${INK};">${escapeHtml(shopName)}</strong>`,
    ...(address.length > 0 ? [escapeHtml(address.join(", "))] : []),
    ...(contact.length > 0 ? [escapeHtml(contact.join(" · "))] : []),
    ...(vat ? [`${escapeHtml(copy.vat)} ${escapeHtml(vat)}`] : []),
  ].join("<br>");

  const html = [
    "<!doctype html>",
    `<html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${escapeHtml(subject)}</title></head>`,
    `<body style="margin:0;padding:0;background:${SURFACE};-webkit-text-size-adjust:100%;">`,
    // the inbox preview line, hidden in the mail
    preheader
      ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(preheader)}&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>`
      : "",
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:${SURFACE};"><tr><td align="center" style="padding:24px 12px;">`,
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:100%;max-width:600px;font-family:Arial,Helvetica,sans-serif;">`,
    // header band
    `<tr><td style="background:${NAVY};border-radius:16px 16px 0 0;padding:28px 32px 24px;">`,
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr><td valign="middle" style="font-size:22px;font-weight:bold;letter-spacing:0.5px;color:#ffffff;">${
      shopHome
        ? `<a href="${escapeHtml(shopHome)}" style="color:#ffffff;text-decoration:none;">${escapeHtml(shopName)}</a>`
        : escapeHtml(shopName)
    }</td>${
      logoSrc
        ? `<td align="right" valign="middle" width="${logoBox.width}" style="width:${logoBox.width}px;padding-left:16px;"><img src="${escapeHtml(logoSrc)}" width="${logoBox.width}" height="${logoBox.height}" alt="${escapeHtml(shopName)}" style="display:block;width:${logoBox.width}px;height:${logoBox.height}px;border:0;outline:none;text-decoration:none;border-radius:${Math.round(logoBox.height / 4)}px;"></td>`
        : look.logoMode === "none"
          ? ""
          : `<td align="right" style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#cfe0ec;">${escapeHtml(locale === "fr" ? "Pharmacie" : locale === "de" ? "Apotheke" : locale === "en" ? "Pharmacy" : "Apotheek")}</td>`
    }</tr></table>`,
    `<div style="margin-top:18px;width:48px;height:4px;border-radius:2px;background:${AMBER};line-height:4px;font-size:0;">&nbsp;</div>`,
    "</td></tr>",
    // content card; a mail with a tone gets a thin bar of its colour on top
    `<tr><td style="background:#ffffff;padding:32px 32px 24px;border-left:1px solid ${LINE};border-right:1px solid ${LINE};${tone ? `border-top:4px solid ${tone.color};` : ""}">`,
    headingHtml(heading, tone, toneLabel),
    bodyHtml,
    buttonHtml,
    "</td></tr>",
    // footer
    `<tr><td style="background:#ffffff;border:1px solid ${LINE};border-top:none;border-radius:0 0 16px 16px;padding:0 32px 28px;">`,
    `<div style="border-top:1px solid ${LINE};padding-top:20px;font-size:13px;line-height:1.6;color:${MUTED};">${footerLines}</div>`,
    "</td></tr>",
    `<tr><td style="padding:18px 32px 0;font-size:12px;line-height:1.6;color:${MUTED};text-align:center;">`,
    escapeHtml(reason),
    preferences
      ? `<br><a href="${escapeHtml(preferences)}" style="color:${NAVY};text-decoration:underline;">${escapeHtml(copy.preferences)}</a>`
      : "",
    shopHome
      ? `${preferences ? " · " : "<br>"}<a href="${escapeHtml(shopHome)}" style="color:${NAVY};text-decoration:underline;">${escapeHtml(copy.visit)}</a>`
      : "",
    "</td></tr>",
    "</table>",
    "</td></tr></table>",
    "</body></html>",
  ]
    .filter((part) => part !== "")
    .join("\n");

  return { subject, preheader, text: plain, html };
}
