/**
 * The pure rules of the back-office e-mail centre (igs-pharma#298): template categories, limits,
 * validation, the Dutch fallback and the ONE branded layout every template is sent in. No database,
 * no clock, no I/O: the back-office preview and the worker render through the same function, so what
 * the owner sees is what the customer gets.
 */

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

/** The system mails, by key: each is sent by an event, at most once per customer. */
export const SYSTEM_EMAIL_KEYS = ["welcome"] as const;
export type SystemEmailKey = (typeof SYSTEM_EMAIL_KEYS)[number];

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

export type EmailIssueCode = "required" | "too_long" | "invalid_link" | "link_needed";

export interface EmailIssue {
  /** `name`, or `<field>.<locale>` (`subject.nl`, `buttonUrl.fr`). */
  readonly path: string;
  readonly code: EmailIssueCode;
}

/** The problems of a template as the owner typed it; empty when it may be saved. */
export function validateEmailTemplate(input: {
  readonly name: string;
  readonly texts: EmailTexts;
}): EmailIssue[] {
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
    if (text.buttonUrl.trim() !== "" && !isValidEmailLink(text.buttonUrl.trim())) {
      issues.push({ path: `buttonUrl.${locale}`, code: "invalid_link" });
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

/** Puts the name in, and tidies a greeting left without one (`Dag ,` → `Dag,`). */
function personalise(value: string, name: string): string {
  return value
    .replaceAll("{{name}}", name)
    .replace(/ +([,!.?])/g, "$1")
    .replace(/ {2,}/g, " ");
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
  | { readonly kind: "ul"; readonly items: readonly string[] };

/** Splits the body into paragraphs and lists. */
function blocks(body: string): Block[] {
  const out: Block[] = [];
  for (const chunk of body.replace(/\r\n?/g, "\n").split(/\n\s*\n/)) {
    const lines = chunk
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l !== "");
    if (lines.length === 0) continue;
    let paragraph: string[] = [];
    let list: string[] = [];
    const flush = () => {
      if (paragraph.length > 0) out.push({ kind: "p", lines: paragraph });
      if (list.length > 0) out.push({ kind: "ul", items: list });
      paragraph = [];
      list = [];
    };
    for (const line of lines) {
      if (/^[-*•] +/.test(line)) {
        if (paragraph.length > 0) {
          out.push({ kind: "p", lines: paragraph });
          paragraph = [];
        }
        list.push(line.replace(/^[-*•] +/, ""));
      } else {
        if (list.length > 0) {
          out.push({ kind: "ul", items: list });
          list = [];
        }
        paragraph.push(line);
      }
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
    readonly marketing: (shop: string) => string;
    readonly preferences: string;
    readonly visit: string;
    readonly vat: string;
  }
> = {
  nl: {
    account: (shop) => `U ontvangt deze e-mail omdat u een account heeft bij ${shop}.`,
    marketing: (shop) =>
      `U ontvangt deze e-mail omdat u heeft gekozen voor nieuws en aanbiedingen van ${shop}.`,
    preferences: "E-mailvoorkeuren wijzigen of uitschrijven",
    visit: "Naar de webwinkel",
    vat: "Btw",
  },
  fr: {
    account: (shop) => `Vous recevez cet e-mail parce que vous avez un compte chez ${shop}.`,
    marketing: (shop) =>
      `Vous recevez cet e-mail parce que vous avez choisi de recevoir les nouvelles et offres de ${shop}.`,
    preferences: "Modifier vos préférences ou vous désinscrire",
    visit: "Vers la boutique",
    vat: "TVA",
  },
  de: {
    account: (shop) => `Sie erhalten diese E-Mail, weil Sie ein Konto bei ${shop} haben.`,
    marketing: (shop) =>
      `Sie erhalten diese E-Mail, weil Sie Neuigkeiten und Angebote von ${shop} erhalten möchten.`,
    preferences: "E-Mail-Einstellungen ändern oder abmelden",
    visit: "Zum Webshop",
    vat: "MwSt.",
  },
  en: {
    account: (shop) => `You receive this e-mail because you have an account with ${shop}.`,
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
 * The subject, plain text and HTML of one mail in the IGS-Pharma layout: a navy band with the name,
 * the heading, the message, one button, and a footer with the pharmacy's details, why the customer
 * gets it and, for a commercial mail, the way to unsubscribe. Table-based with inline styles (the
 * only layout every mail client renders), 600 px wide, fluid below.
 */
export function renderEmail(input: RenderEmailInput): RenderedEmail {
  const locale: EmailLocale = isEmailLocale(input.locale) ? input.locale : EMAIL_FALLBACK_LOCALE;
  const text = resolveEmailText(input.texts, locale);
  const name = oneLine(input.name);
  const shopName = real(input.footer.shopName) ?? "IGS-Pharma";
  const copy = FOOTER_COPY[locale];
  const marketing = needsMarketingConsent(input.category);

  const subject = oneLine(personalise(text.subject, name)).slice(0, EMAIL_LIMITS.subject);
  const preheader = oneLine(personalise(text.preheader, name));
  const heading = oneLine(personalise(text.heading, name));
  const body = blocks(personalise(text.body, name));
  const buttonHref =
    text.buttonText !== "" ? resolveLink(text.buttonUrl, input.shopUrl) : (null as string | null);
  const button = buttonHref ? { label: oneLine(text.buttonText), href: buttonHref } : null;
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
  const reason = marketing ? copy.marketing(shopName) : copy.account(shopName);

  // ---- plain text
  const textLines: string[] = [];
  if (heading) textLines.push(heading, "");
  for (const block of body) {
    if (block.kind === "p")
      textLines.push(block.lines.map((l) => inlineText(l, input.shopUrl)).join("\n"), "");
    else textLines.push(...block.items.map((i) => `• ${inlineText(i, input.shopUrl)}`), "");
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
      block.kind === "p"
        ? para(block.lines.map((l) => inlineHtml(l, input.shopUrl)).join("<br>"))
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
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr><td style="font-size:22px;font-weight:bold;letter-spacing:0.5px;color:#ffffff;">${
      shopHome
        ? `<a href="${escapeHtml(shopHome)}" style="color:#ffffff;text-decoration:none;">${escapeHtml(shopName)}</a>`
        : escapeHtml(shopName)
    }</td><td align="right" style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#cfe0ec;">${escapeHtml(locale === "fr" ? "Pharmacie" : locale === "de" ? "Apotheke" : locale === "en" ? "Pharmacy" : "Apotheek")}</td></tr></table>`,
    `<div style="margin-top:18px;width:48px;height:4px;border-radius:2px;background:${AMBER};line-height:4px;font-size:0;">&nbsp;</div>`,
    "</td></tr>",
    // content card
    `<tr><td style="background:#ffffff;padding:32px 32px 24px;border-left:1px solid ${LINE};border-right:1px solid ${LINE};">`,
    heading
      ? `<h1 style="margin:0 0 20px;font-size:26px;line-height:1.25;font-weight:bold;color:${NAVY};">${escapeHtml(heading)}</h1>`
      : "",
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

/**
 * The welcome mail's starter copy (formal address), seeded with the template: what a new customer
 * reads, until the owner changes it in the back-office.
 */
export const WELCOME_TEXTS: EmailTexts = {
  nl: {
    subject: "Welkom bij IGS-Pharma, {{name}}",
    preheader: "Uw account is klaar. Zo haalt u het meeste uit onze online apotheek.",
    heading: "Welkom bij IGS-Pharma",
    body: [
      "Dag {{name}},",
      "Fijn dat u er bent! Uw account bij onze online apotheek is klaar. Hier vindt u alles om meteen goed te starten.",
      "**Wat u bij ons kunt doen:**",
      "- Zoek en bestel uw vrij verkrijgbare geneesmiddelen en verzorgingsproducten, in vier talen",
      "- Haal uw bestelling af in de apotheek of laat ze thuis leveren",
      "- Volg uw bestellingen en bewaar uw adressen onder **Mijn account**",
      "- Beheer zelf uw privacy- en e-mailvoorkeuren, wanneer u maar wilt",
      "**Een vraag over een geneesmiddel?** Onze apothekers helpen u graag, in de apotheek of telefonisch. Lees altijd de bijsluiter en vraag advies bij twijfel.",
      "Tot binnenkort!",
    ]
      .join("\n\n")
      .replaceAll("\n\n- ", "\n- "),
    buttonText: "Ontdek de webwinkel",
    buttonUrl: "/nl",
  },
  fr: {
    subject: "Bienvenue chez IGS-Pharma, {{name}}",
    preheader:
      "Votre compte est prêt. Voici comment profiter au mieux de notre pharmacie en ligne.",
    heading: "Bienvenue chez IGS-Pharma",
    body: [
      "Bonjour {{name}},",
      "Nous sommes ravis de vous accueillir ! Votre compte sur notre pharmacie en ligne est prêt. Voici l'essentiel pour bien commencer.",
      "**Ce que vous pouvez faire chez nous :**",
      "- Rechercher et commander vos médicaments sans ordonnance et produits de soin, en quatre langues",
      "- Retirer votre commande à la pharmacie ou la faire livrer à domicile",
      "- Suivre vos commandes et enregistrer vos adresses dans **Mon compte**",
      "- Gérer vous-même vos préférences de confidentialité et d'e-mail, à tout moment",
      "**Une question sur un médicament ?** Nos pharmaciens vous conseillent volontiers, à la pharmacie ou par téléphone. Lisez toujours la notice et demandez conseil en cas de doute.",
      "À bientôt !",
    ]
      .join("\n\n")
      .replaceAll("\n\n- ", "\n- "),
    buttonText: "Découvrir la boutique",
    buttonUrl: "/fr",
  },
  de: {
    subject: "Willkommen bei IGS-Pharma, {{name}}",
    preheader: "Ihr Konto ist bereit. So nutzen Sie unsere Online-Apotheke optimal.",
    heading: "Willkommen bei IGS-Pharma",
    body: [
      "Guten Tag {{name}},",
      "Schön, dass Sie da sind! Ihr Konto in unserer Online-Apotheke ist bereit. Hier finden Sie alles für einen guten Start.",
      "**Das können Sie bei uns tun:**",
      "- Rezeptfreie Arzneimittel und Pflegeprodukte suchen und bestellen, in vier Sprachen",
      "- Ihre Bestellung in der Apotheke abholen oder nach Hause liefern lassen",
      "- Ihre Bestellungen verfolgen und Adressen unter **Mein Konto** speichern",
      "- Ihre Datenschutz- und E-Mail-Einstellungen jederzeit selbst verwalten",
      "**Eine Frage zu einem Arzneimittel?** Unsere Apotheker beraten Sie gern, in der Apotheke oder telefonisch. Lesen Sie immer die Packungsbeilage und fragen Sie im Zweifel nach.",
      "Bis bald!",
    ]
      .join("\n\n")
      .replaceAll("\n\n- ", "\n- "),
    buttonText: "Zum Webshop",
    buttonUrl: "/de",
  },
  en: {
    subject: "Welcome to IGS-Pharma, {{name}}",
    preheader: "Your account is ready. Here is how to get the most out of our online pharmacy.",
    heading: "Welcome to IGS-Pharma",
    body: [
      "Hello {{name}},",
      "We are glad you are here! Your account with our online pharmacy is ready. Here is everything you need to get off to a good start.",
      "**What you can do with us:**",
      "- Find and order your over-the-counter medicines and care products, in four languages",
      "- Collect your order at the pharmacy or have it delivered to your door",
      "- Follow your orders and save your addresses under **My account**",
      "- Manage your privacy and e-mail preferences yourself, whenever you like",
      "**A question about a medicine?** Our pharmacists are happy to help, at the pharmacy or by phone. Always read the leaflet and ask for advice when in doubt.",
      "See you soon!",
    ]
      .join("\n\n")
      .replaceAll("\n\n- ", "\n- "),
    buttonText: "Visit the webshop",
    buttonUrl: "/en",
  },
};
