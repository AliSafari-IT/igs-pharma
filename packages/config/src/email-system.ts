/**
 * The automatic e-mails of the shop (igs-pharma#298 follow-up): every mail the shop sends by itself
 * when something happens to an account or an order, as one catalogue the back-office e-mail centre
 * lists, edits and previews and the worker renders. Each has a fixed key, the values it may put in
 * (`{{reference}}`, `{{link}}`…), the ones it can never go without, and its starter words in the four
 * languages: what the customer reads until the owner changes them in the back-office.
 *
 * Pure data and rules: no database, no I/O. Types only from `./email` (it re-exports this file).
 */
import type { EmailLocaleText, EmailTexts } from "./email";
import type { EmailTone } from "./email-look";

/**
 * The values a mail may hold. `{{name}}` is the person's name everywhere; the others are given by the
 * event that sends the mail:
 * - `code`: a 6-digit sign-in code (on a line of its own it is shown large);
 * - `link`: the one link the mail is about (confirm the address, choose a password, sign in);
 * - `reference`: the order reference, `IGS-2026-000123`;
 * - `amount`: a refund's amount, `€ 12,50`;
 * - `tracking_link`: the carrier's tracking page (the button is left out when there is none).
 */
export const EMAIL_VARIABLES = [
  "name",
  "code",
  "link",
  "reference",
  "amount",
  "tracking_link",
] as const;
export type EmailVariable = (typeof EMAIL_VARIABLES)[number];
export type EmailVariables = { readonly [V in EmailVariable]?: string | undefined };

/** The variables whose value is a link the shop made; they may be the button's link. */
export const LINK_VARIABLES: readonly EmailVariable[] = ["link", "tracking_link"];

export const SYSTEM_EMAIL_KEYS = [
  "welcome",
  "verify_email",
  "reset_password",
  "password_changed",
  "account_exists",
  "sign_in_code",
  "register_code",
  "customer_invited",
  "customer_sign_in",
  "staff_enrol_code",
  "order_received",
  "order_payment_failed",
  "order_stock_short",
  "order_ready_for_pickup",
  "order_shipped",
  "order_refund_initiated",
  "order_refund_completed",
  "order_recall_notice",
] as const;
export type SystemEmailKey = (typeof SYSTEM_EMAIL_KEYS)[number];

export const isSystemEmailKey = (value: string): value is SystemEmailKey =>
  (SYSTEM_EMAIL_KEYS as readonly string[]).includes(value);

export const SYSTEM_EMAIL_GROUPS = ["account", "orders"] as const;
export type SystemEmailGroup = (typeof SYSTEM_EMAIL_GROUPS)[number];

export interface SystemEmailSpec {
  readonly group: SystemEmailGroup;
  /** The name staff see in the e-mail centre. */
  readonly name: string;
  /** When the shop sends it, for staff. */
  readonly when: string;
  /** The values it may hold (beyond these, a `{{…}}` stays as typed). */
  readonly variables: readonly EmailVariable[];
  /** The values every language must keep: a mail without its code or link is useless. */
  readonly required: readonly EmailVariable[];
  /**
   * Whether the owner may switch it off. Security mails (codes, links, a changed password) and the
   * mails about a paid order or a recall always go out.
   */
  readonly canSwitchOff: boolean;
  /**
   * Why the person gets it, in the footer: they have an account, or (`address`) this address was
   * given to the shop (a sign-up code, an invitation: there may be no account yet).
   */
  readonly reason?: "address";
  /** The badge it starts with (the owner may pick another in the e-mail centre). */
  readonly tone: EmailTone;
}

export const SYSTEM_EMAILS: Readonly<Record<SystemEmailKey, SystemEmailSpec>> = {
  welcome: {
    group: "account",
    name: "Welcome mail",
    when: "Once, right after a customer creates an account.",
    variables: ["name"],
    required: [],
    canSwitchOff: true,
    tone: "success",
  },
  verify_email: {
    group: "account",
    name: "Confirm e-mail address",
    when: "After signing up with a password: the link that confirms the address (valid 24 hours).",
    variables: ["name", "link"],
    required: ["link"],
    canSwitchOff: false,
    tone: "info",
  },
  reset_password: {
    group: "account",
    name: "Choose a new password",
    when: "When a customer asks for a new password: the link to choose one (valid 1 hour).",
    variables: ["name", "link"],
    required: ["link"],
    canSwitchOff: false,
    tone: "info",
  },
  password_changed: {
    group: "account",
    name: "Password changed",
    when: "Right after a customer's password was changed or reset, so they notice if it was not them.",
    variables: ["name"],
    required: [],
    canSwitchOff: false,
    tone: "info",
  },
  account_exists: {
    group: "account",
    name: "Account already exists",
    when: "When someone tries to sign up with an address that already has an account.",
    variables: ["name"],
    required: [],
    canSwitchOff: false,
    tone: "info",
  },
  sign_in_code: {
    group: "account",
    name: "Sign-in code",
    when: "When a customer signs in with a code by e-mail (valid 10 minutes).",
    variables: ["code"],
    required: ["code"],
    canSwitchOff: false,
    tone: "info",
  },
  register_code: {
    group: "account",
    name: "Sign-up code",
    when: "When someone creates an account with a code by e-mail (valid 10 minutes).",
    variables: ["code"],
    required: ["code"],
    canSwitchOff: false,
    reason: "address",
    tone: "info",
  },
  customer_invited: {
    group: "account",
    name: "Invitation to the webshop",
    when: "When staff invite a customer (Customer invitations) to create a webshop account.",
    variables: ["link"],
    required: [],
    canSwitchOff: false,
    reason: "address",
    tone: "info",
  },
  customer_sign_in: {
    group: "account",
    name: "Help signing in",
    when: "When staff send a customer the way back into their account (Customers page).",
    variables: ["name", "link"],
    required: [],
    canSwitchOff: false,
    tone: "info",
  },
  staff_enrol_code: {
    group: "account",
    name: "Staff passkey code",
    when: "To staff, not customers: the code to set up a passkey for the back-office.",
    variables: ["code"],
    required: ["code"],
    canSwitchOff: false,
    tone: "info",
  },
  order_received: {
    group: "orders",
    name: "Order placed and paid",
    when: "When an order is paid: the pharmacy now checks it.",
    variables: ["name", "reference"],
    required: ["reference"],
    canSwitchOff: false,
    tone: "success",
  },
  order_payment_failed: {
    group: "orders",
    name: "Payment failed",
    when: "When the payment of an order failed or was cancelled: the order is cancelled, nothing was charged.",
    variables: ["name", "reference"],
    required: ["reference"],
    canSwitchOff: true,
    tone: "failure",
  },
  order_stock_short: {
    group: "orders",
    name: "Paid, but a product is unavailable",
    when: "When an order was paid but its stock is gone: staff will contact the customer.",
    variables: ["name", "reference"],
    required: ["reference"],
    canSwitchOff: false,
    tone: "warning",
  },
  order_ready_for_pickup: {
    group: "orders",
    name: "Ready for pickup",
    when: "When a pickup order is checked and ready at the pharmacy.",
    variables: ["name", "reference"],
    required: ["reference"],
    canSwitchOff: false,
    tone: "success",
  },
  order_shipped: {
    group: "orders",
    name: "Order shipped",
    when: "When a delivery order is handed to the carrier, with the tracking link.",
    variables: ["name", "reference", "tracking_link"],
    required: ["reference"],
    canSwitchOff: false,
    tone: "success",
  },
  order_refund_initiated: {
    group: "orders",
    name: "Order cancelled, refund started",
    when: "When a paid order is cancelled and its refund is started.",
    variables: ["name", "reference", "amount"],
    required: ["reference", "amount"],
    canSwitchOff: false,
    tone: "info",
  },
  order_refund_completed: {
    group: "orders",
    name: "Refund completed",
    when: "When the payment provider has paid a refund back.",
    variables: ["name", "reference", "amount"],
    required: ["reference", "amount"],
    canSwitchOff: false,
    tone: "success",
  },
  order_recall_notice: {
    group: "orders",
    name: "Recall notice",
    when: "When a product of a paid order is recalled. It names the order, never the product.",
    variables: ["name", "reference"],
    required: ["reference"],
    canSwitchOff: false,
    tone: "danger",
  },
};

/** What the back-office preview and a test mail put in for each value. */
export const SAMPLE_EMAIL_VARIABLES: Readonly<Record<EmailVariable, string>> = {
  name: "Marie",
  code: "482913",
  link: "https://igs-pharma.be/nl/account",
  reference: "IGS-2026-000123",
  amount: "€ 12,50",
  tracking_link: "https://tracking.sendcloud.sc/forward?carrier=bpost&code=EXAMPLE",
};

const NUMBER_LOCALE: Record<string, string> = {
  nl: "nl-BE",
  fr: "fr-BE",
  de: "de-BE",
  en: "en-BE",
};

/** 1250 cents → "€ 12,50" in the mail's language. */
export const formatEmailAmount = (cents: number, locale: string): string =>
  new Intl.NumberFormat(NUMBER_LOCALE[locale] ?? "nl-BE", { style: "currency", currency: "EUR" })
    .format(cents / 100)
    // a plain space: the narrow and non-breaking ones show as odd characters in some mail clients
    .replace(/[\u00a0\u202f]/g, " ");

// ── starter words ────────────────────────────────────────────────────────────────────────────────

/** Paragraphs joined by a blank line; a list's items (`- …`) stay on consecutive lines. */
const body = (...paragraphs: readonly string[]): string =>
  paragraphs.join("\n\n").replaceAll("\n\n- ", "\n- ");

const text = (t: Partial<EmailLocaleText> & Pick<EmailLocaleText, "subject" | "body">) => ({
  preheader: "",
  heading: "",
  buttonText: "",
  buttonUrl: "",
  ...t,
});

const SIGN = {
  nl: "Het team van IGS-Pharma",
  fr: "L'équipe d'IGS-Pharma",
  de: "Das Team von IGS-Pharma",
  en: "The IGS-Pharma team",
} as const;

/** The welcome mail's starter copy (formal address); seeded with the template by migration 0124. */
export const WELCOME_TEXTS: EmailTexts = {
  nl: text({
    subject: "Welkom bij IGS-Pharma, {{name}}",
    preheader: "Uw account is klaar. Zo haalt u het meeste uit onze online apotheek.",
    heading: "Welkom bij IGS-Pharma",
    body: body(
      "Dag {{name}},",
      "Fijn dat u er bent! Uw account bij onze online apotheek is klaar. Hier vindt u alles om meteen goed te starten.",
      "**Wat u bij ons kunt doen:**",
      "- Zoek en bestel uw vrij verkrijgbare geneesmiddelen en verzorgingsproducten, in vier talen",
      "- Haal uw bestelling af in de apotheek of laat ze thuis leveren",
      "- Volg uw bestellingen en bewaar uw adressen onder **Mijn account**",
      "- Beheer zelf uw privacy- en e-mailvoorkeuren, wanneer u maar wilt",
      "**Een vraag over een geneesmiddel?** Onze apothekers helpen u graag, in de apotheek of telefonisch. Lees altijd de bijsluiter en vraag advies bij twijfel.",
      "Tot binnenkort!",
    ),
    buttonText: "Ontdek de webwinkel",
    buttonUrl: "/nl",
  }),
  fr: text({
    subject: "Bienvenue chez IGS-Pharma, {{name}}",
    preheader:
      "Votre compte est prêt. Voici comment profiter au mieux de notre pharmacie en ligne.",
    heading: "Bienvenue chez IGS-Pharma",
    body: body(
      "Bonjour {{name}},",
      "Nous sommes ravis de vous accueillir ! Votre compte sur notre pharmacie en ligne est prêt. Voici l'essentiel pour bien commencer.",
      "**Ce que vous pouvez faire chez nous :**",
      "- Rechercher et commander vos médicaments sans ordonnance et produits de soin, en quatre langues",
      "- Retirer votre commande à la pharmacie ou la faire livrer à domicile",
      "- Suivre vos commandes et enregistrer vos adresses dans **Mon compte**",
      "- Gérer vous-même vos préférences de confidentialité et d'e-mail, à tout moment",
      "**Une question sur un médicament ?** Nos pharmaciens vous conseillent volontiers, à la pharmacie ou par téléphone. Lisez toujours la notice et demandez conseil en cas de doute.",
      "À bientôt !",
    ),
    buttonText: "Découvrir la boutique",
    buttonUrl: "/fr",
  }),
  de: text({
    subject: "Willkommen bei IGS-Pharma, {{name}}",
    preheader: "Ihr Konto ist bereit. So nutzen Sie unsere Online-Apotheke optimal.",
    heading: "Willkommen bei IGS-Pharma",
    body: body(
      "Guten Tag {{name}},",
      "Schön, dass Sie da sind! Ihr Konto in unserer Online-Apotheke ist bereit. Hier finden Sie alles für einen guten Start.",
      "**Das können Sie bei uns tun:**",
      "- Rezeptfreie Arzneimittel und Pflegeprodukte suchen und bestellen, in vier Sprachen",
      "- Ihre Bestellung in der Apotheke abholen oder nach Hause liefern lassen",
      "- Ihre Bestellungen verfolgen und Adressen unter **Mein Konto** speichern",
      "- Ihre Datenschutz- und E-Mail-Einstellungen jederzeit selbst verwalten",
      "**Eine Frage zu einem Arzneimittel?** Unsere Apotheker beraten Sie gern, in der Apotheke oder telefonisch. Lesen Sie immer die Packungsbeilage und fragen Sie im Zweifel nach.",
      "Bis bald!",
    ),
    buttonText: "Zum Webshop",
    buttonUrl: "/de",
  }),
  en: text({
    subject: "Welcome to IGS-Pharma, {{name}}",
    preheader: "Your account is ready. Here is how to get the most out of our online pharmacy.",
    heading: "Welcome to IGS-Pharma",
    body: body(
      "Hello {{name}},",
      "We are glad you are here! Your account with our online pharmacy is ready. Here is everything you need to get off to a good start.",
      "**What you can do with us:**",
      "- Find and order your over-the-counter medicines and care products, in four languages",
      "- Collect your order at the pharmacy or have it delivered to your door",
      "- Follow your orders and save your addresses under **My account**",
      "- Manage your privacy and e-mail preferences yourself, whenever you like",
      "**A question about a medicine?** Our pharmacists are happy to help, at the pharmacy or by phone. Always read the leaflet and ask for advice when in doubt.",
      "See you soon!",
    ),
    buttonText: "Visit the webshop",
    buttonUrl: "/en",
  }),
};

const GREET = {
  nl: "Dag {{name}},",
  fr: "Bonjour {{name}},",
  de: "Guten Tag {{name}},",
  en: "Hello {{name}},",
} as const;
type L = keyof typeof GREET;

/** A mail with a greeting, its paragraphs and the sign-off, per language. */
const mail = (
  copy: Record<
    L,
    {
      readonly subject: string;
      readonly heading?: string;
      readonly preheader?: string;
      readonly lines: readonly string[];
      readonly buttonText?: string;
      readonly buttonUrl?: string;
      /** No greeting: a code mail may go to an address without an account. */
      readonly noGreeting?: true;
    }
  >,
): EmailTexts => {
  const out = {} as Record<L, EmailLocaleText>;
  for (const locale of Object.keys(GREET) as L[]) {
    const c = copy[locale];
    out[locale] = text({
      subject: c.subject,
      preheader: c.preheader ?? "",
      heading: c.heading ?? "",
      // a mail with a button ends with it; one without ends with the sign-off
      body: body(
        ...(c.noGreeting ? [] : [GREET[locale]]),
        ...c.lines,
        ...(c.buttonText ? [] : [SIGN[locale]]),
      ),
      buttonText: c.buttonText ?? "",
      buttonUrl: c.buttonUrl ?? "",
    });
  }
  return out;
};

const CODE_NOTE = {
  nl: "De code werkt 10 minuten en één keer. Geef hem aan niemand: IGS-Pharma vraagt er nooit om.",
  fr: "Il est valable 10 minutes et une seule fois. Ne le communiquez à personne : IGS-Pharma ne vous le demandera jamais.",
  de: "Er gilt 10 Minuten und nur einmal. Geben Sie ihn niemandem weiter: IGS-Pharma fragt nie danach.",
  en: "It works for 10 minutes and only once. Never share it: IGS-Pharma will never ask you for it.",
} as const;

/**
 * The starter words of every automatic mail. The account and order mails carry the wording they had
 * before they moved into the e-mail centre; the order wording is interim until the titular
 * pharmacist or counsel approves it (igs-pharma#238 items 3.4, 3.5, `LAUNCH_DECISIONS.orderMailWording`).
 */
export const SYSTEM_EMAIL_TEXTS: Readonly<Record<SystemEmailKey, EmailTexts>> = {
  welcome: WELCOME_TEXTS,

  verify_email: mail({
    nl: {
      subject: "Bevestig uw e-mailadres",
      heading: "Bevestig uw e-mailadres",
      lines: [
        "Bedankt voor het aanmaken van uw account bij IGS-Pharma.",
        "Bevestig uw e-mailadres met de knop hieronder. De link is 24 uur geldig.",
        "Heeft u dit niet zelf gevraagd? Dan kunt u deze e-mail negeren.",
      ],
      buttonText: "E-mailadres bevestigen",
      buttonUrl: "{{link}}",
    },
    fr: {
      subject: "Confirmez votre adresse e-mail",
      heading: "Confirmez votre adresse e-mail",
      lines: [
        "Merci d'avoir créé votre compte chez IGS-Pharma.",
        "Confirmez votre adresse e-mail avec le bouton ci-dessous. Le lien est valable 24 heures.",
        "Vous n'êtes pas à l'origine de cette demande ? Vous pouvez ignorer cet e-mail.",
      ],
      buttonText: "Confirmer l'adresse e-mail",
      buttonUrl: "{{link}}",
    },
    de: {
      subject: "Bestätigen Sie Ihre E-Mail-Adresse",
      heading: "Bestätigen Sie Ihre E-Mail-Adresse",
      lines: [
        "Vielen Dank für die Erstellung Ihres Kontos bei IGS-Pharma.",
        "Bestätigen Sie Ihre E-Mail-Adresse über die Schaltfläche unten. Der Link ist 24 Stunden gültig.",
        "Sie haben das nicht selbst veranlasst? Dann können Sie diese E-Mail ignorieren.",
      ],
      buttonText: "E-Mail-Adresse bestätigen",
      buttonUrl: "{{link}}",
    },
    en: {
      subject: "Confirm your e-mail address",
      heading: "Confirm your e-mail address",
      lines: [
        "Thank you for creating your IGS-Pharma account.",
        "Confirm your e-mail address with the button below. The link is valid for 24 hours.",
        "Did not ask for this? You can ignore this e-mail.",
      ],
      buttonText: "Confirm e-mail address",
      buttonUrl: "{{link}}",
    },
  }),

  reset_password: mail({
    nl: {
      subject: "Stel een nieuw wachtwoord in",
      heading: "Kies een nieuw wachtwoord",
      lines: [
        "Er werd gevraagd om het wachtwoord van uw IGS-Pharma-account opnieuw in te stellen.",
        "Kies een nieuw wachtwoord met de knop hieronder. De link is 1 uur geldig.",
        "Heeft u dit niet zelf gevraagd? Negeer deze e-mail: uw wachtwoord blijft ongewijzigd.",
      ],
      buttonText: "Nieuw wachtwoord kiezen",
      buttonUrl: "{{link}}",
    },
    fr: {
      subject: "Choisissez un nouveau mot de passe",
      heading: "Choisissez un nouveau mot de passe",
      lines: [
        "La réinitialisation du mot de passe de votre compte IGS-Pharma a été demandée.",
        "Choisissez un nouveau mot de passe avec le bouton ci-dessous. Le lien est valable 1 heure.",
        "Vous n'êtes pas à l'origine de cette demande ? Ignorez cet e-mail : votre mot de passe reste inchangé.",
      ],
      buttonText: "Choisir un nouveau mot de passe",
      buttonUrl: "{{link}}",
    },
    de: {
      subject: "Neues Passwort festlegen",
      heading: "Neues Passwort festlegen",
      lines: [
        "Für Ihr IGS-Pharma-Konto wurde das Zurücksetzen des Passworts angefordert.",
        "Legen Sie über die Schaltfläche unten ein neues Passwort fest. Der Link ist 1 Stunde gültig.",
        "Sie haben das nicht selbst veranlasst? Ignorieren Sie diese E-Mail: Ihr Passwort bleibt unverändert.",
      ],
      buttonText: "Neues Passwort festlegen",
      buttonUrl: "{{link}}",
    },
    en: {
      subject: "Choose a new password",
      heading: "Choose a new password",
      lines: [
        "A password reset was requested for your IGS-Pharma account.",
        "Choose a new password with the button below. The link is valid for 1 hour.",
        "Did not ask for this? Ignore this e-mail: your password stays as it is.",
      ],
      buttonText: "Choose a new password",
      buttonUrl: "{{link}}",
    },
  }),

  password_changed: mail({
    nl: {
      subject: "Uw wachtwoord is gewijzigd",
      heading: "Uw wachtwoord is gewijzigd",
      lines: [
        "Het wachtwoord van uw IGS-Pharma-account is zonet gewijzigd.",
        "Was u dit zelf? Dan hoeft u niets te doen.",
        "**Was u dit niet?** Kies dan meteen een nieuw wachtwoord via de knop hieronder en neem contact op met de apotheek.",
      ],
      buttonText: "Nieuw wachtwoord kiezen",
      buttonUrl: "/nl/account/forgot-password",
    },
    fr: {
      subject: "Votre mot de passe a été modifié",
      heading: "Votre mot de passe a été modifié",
      lines: [
        "Le mot de passe de votre compte IGS-Pharma vient d'être modifié.",
        "C'était vous ? Vous n'avez rien à faire.",
        "**Ce n'était pas vous ?** Choisissez tout de suite un nouveau mot de passe avec le bouton ci-dessous et contactez la pharmacie.",
      ],
      buttonText: "Choisir un nouveau mot de passe",
      buttonUrl: "/fr/account/forgot-password",
    },
    de: {
      subject: "Ihr Passwort wurde geändert",
      heading: "Ihr Passwort wurde geändert",
      lines: [
        "Das Passwort Ihres IGS-Pharma-Kontos wurde soeben geändert.",
        "Waren Sie das? Dann müssen Sie nichts tun.",
        "**Waren Sie das nicht?** Legen Sie sofort über die Schaltfläche unten ein neues Passwort fest und wenden Sie sich an die Apotheke.",
      ],
      buttonText: "Neues Passwort festlegen",
      buttonUrl: "/de/account/forgot-password",
    },
    en: {
      subject: "Your password was changed",
      heading: "Your password was changed",
      lines: [
        "The password of your IGS-Pharma account has just been changed.",
        "Was that you? Then you do not need to do anything.",
        "**Was it not you?** Choose a new password right away with the button below and contact the pharmacy.",
      ],
      buttonText: "Choose a new password",
      buttonUrl: "/en/account/forgot-password",
    },
  }),

  account_exists: mail({
    nl: {
      subject: "U heeft al een account",
      lines: [
        "Iemand probeerde een account aan te maken met dit e-mailadres, maar u heeft al een account bij IGS-Pharma.",
        "Was u dat zelf? Meld u dan aan op de webwinkel, of kies 'Wachtwoord vergeten' als u uw wachtwoord niet meer weet.",
        "Was u dat niet? Dan hoeft u niets te doen: er werd niets gewijzigd.",
      ],
      buttonText: "Aanmelden",
      buttonUrl: "/nl/account/sign-in",
    },
    fr: {
      subject: "Vous avez déjà un compte",
      lines: [
        "Quelqu'un a essayé de créer un compte avec cette adresse e-mail, mais vous avez déjà un compte chez IGS-Pharma.",
        "C'était vous ? Connectez-vous sur la boutique en ligne, ou choisissez « Mot de passe oublié » si vous ne vous en souvenez plus.",
        "Ce n'était pas vous ? Vous n'avez rien à faire : rien n'a été modifié.",
      ],
      buttonText: "Se connecter",
      buttonUrl: "/fr/account/sign-in",
    },
    de: {
      subject: "Sie haben bereits ein Konto",
      lines: [
        "Jemand hat versucht, mit dieser E-Mail-Adresse ein Konto zu erstellen, aber Sie haben bereits ein Konto bei IGS-Pharma.",
        "Waren Sie das? Melden Sie sich im Webshop an oder wählen Sie „Passwort vergessen“, falls Sie Ihr Passwort nicht mehr wissen.",
        "Waren Sie das nicht? Dann müssen Sie nichts tun: Es wurde nichts geändert.",
      ],
      buttonText: "Anmelden",
      buttonUrl: "/de/account/sign-in",
    },
    en: {
      subject: "You already have an account",
      lines: [
        "Someone tried to create an account with this e-mail address, but you already have an IGS-Pharma account.",
        "Was that you? Sign in on the webshop, or choose “Forgot password” if you no longer know your password.",
        "Was it not you? You do not need to do anything: nothing was changed.",
      ],
      buttonText: "Sign in",
      buttonUrl: "/en/account/sign-in",
    },
  }),

  sign_in_code: mail({
    nl: {
      subject: "Uw aanmeldcode voor IGS-Pharma",
      noGreeting: true,
      lines: [
        "U meldt zich aan bij de webwinkel van IGS-Pharma. Uw code is:",
        "{{code}}",
        CODE_NOTE.nl,
        "Was u dit niet? Dan kunt u deze e-mail negeren: zonder de code kan niemand zich aanmelden.",
      ],
    },
    fr: {
      subject: "Votre code de connexion IGS-Pharma",
      noGreeting: true,
      lines: [
        "Vous vous connectez à la boutique en ligne d'IGS-Pharma. Votre code est :",
        "{{code}}",
        CODE_NOTE.fr,
        "Ce n'était pas vous ? Ignorez cet e-mail : sans le code, personne ne peut se connecter.",
      ],
    },
    de: {
      subject: "Ihr Anmeldecode für IGS-Pharma",
      noGreeting: true,
      lines: [
        "Sie melden sich im Webshop von IGS-Pharma an. Ihr Code lautet:",
        "{{code}}",
        CODE_NOTE.de,
        "Waren Sie das nicht? Dann ignorieren Sie diese E-Mail: Ohne den Code kann sich niemand anmelden.",
      ],
    },
    en: {
      subject: "Your IGS-Pharma sign-in code",
      noGreeting: true,
      lines: [
        "You are signing in to the IGS-Pharma webshop. Your code is:",
        "{{code}}",
        CODE_NOTE.en,
        "Was it not you? Ignore this e-mail: nobody can sign in without the code.",
      ],
    },
  }),

  register_code: mail({
    nl: {
      subject: "Bevestig uw e-mailadres voor IGS-Pharma",
      noGreeting: true,
      lines: [
        "U maakt een account aan bij de webwinkel van IGS-Pharma. Uw code is:",
        "{{code}}",
        CODE_NOTE.nl,
        "Was u dit niet? Dan kunt u deze e-mail negeren: er wordt geen account aangemaakt.",
      ],
    },
    fr: {
      subject: "Confirmez votre adresse e-mail pour IGS-Pharma",
      noGreeting: true,
      lines: [
        "Vous créez un compte sur la boutique en ligne d'IGS-Pharma. Votre code est :",
        "{{code}}",
        CODE_NOTE.fr,
        "Ce n'était pas vous ? Ignorez cet e-mail : aucun compte ne sera créé.",
      ],
    },
    de: {
      subject: "Bestätigen Sie Ihre E-Mail-Adresse für IGS-Pharma",
      noGreeting: true,
      lines: [
        "Sie erstellen ein Konto im Webshop von IGS-Pharma. Ihr Code lautet:",
        "{{code}}",
        CODE_NOTE.de,
        "Waren Sie das nicht? Dann ignorieren Sie diese E-Mail: Es wird kein Konto erstellt.",
      ],
    },
    en: {
      subject: "Confirm your e-mail address for IGS-Pharma",
      noGreeting: true,
      lines: [
        "You are creating an account on the IGS-Pharma webshop. Your code is:",
        "{{code}}",
        CODE_NOTE.en,
        "Was it not you? Ignore this e-mail: no account will be created.",
      ],
    },
  }),

  customer_invited: mail({
    nl: {
      subject: "Uw account bij de webwinkel van IGS-Pharma",
      noGreeting: true,
      lines: [
        "Dag,",
        "U vroeg ons in de apotheek of aan de telefoon om een account voor de webwinkel van IGS-Pharma.",
        "Maak het aan met dit e-mailadres en volg dan de instructies in de volgende e-mail om het te bevestigen. Wij maken geen account aan zonder u, en we vragen u nooit om een code of wachtwoord door te geven.",
        "Vroeg u hier niet om? Dan hoeft u niets te doen: er wordt geen account aangemaakt.",
      ],
      buttonText: "Account aanmaken",
      buttonUrl: "{{link}}",
    },
    fr: {
      subject: "Votre compte sur la boutique en ligne d'IGS-Pharma",
      noGreeting: true,
      lines: [
        "Bonjour,",
        "Vous nous avez demandé, à la pharmacie ou par téléphone, un compte pour la boutique en ligne d'IGS-Pharma.",
        "Créez-le avec cette adresse e-mail, puis suivez les instructions de l'e-mail suivant pour la confirmer. Nous ne créons aucun compte sans vous et ne vous demandons jamais de nous communiquer un code ou un mot de passe.",
        "Vous n'avez rien demandé ? Vous n'avez rien à faire : aucun compte ne sera créé.",
      ],
      buttonText: "Créer un compte",
      buttonUrl: "{{link}}",
    },
    de: {
      subject: "Ihr Konto im Webshop von IGS-Pharma",
      noGreeting: true,
      lines: [
        "Guten Tag,",
        "Sie haben uns in der Apotheke oder am Telefon um ein Konto für den Webshop von IGS-Pharma gebeten.",
        "Erstellen Sie es mit dieser E-Mail-Adresse und folgen Sie dann den Anweisungen in der nächsten E-Mail, um sie zu bestätigen. Wir erstellen kein Konto ohne Sie und bitten Sie nie, uns einen Code oder ein Passwort mitzuteilen.",
        "Sie haben nichts angefragt? Dann müssen Sie nichts tun: Es wird kein Konto erstellt.",
      ],
      buttonText: "Konto erstellen",
      buttonUrl: "{{link}}",
    },
    en: {
      subject: "Your account on the IGS-Pharma webshop",
      noGreeting: true,
      lines: [
        "Hello,",
        "You asked us, at the pharmacy or on the phone, for an account on the IGS-Pharma webshop.",
        "Create it with this e-mail address, then follow the instructions in the next e-mail to confirm it. We never create an account without you, and we never ask you to tell us a code or a password.",
        "Did not ask for this? You do not need to do anything: no account is created.",
      ],
      buttonText: "Create an account",
      buttonUrl: "{{link}}",
    },
  }),

  customer_sign_in: mail({
    nl: {
      subject: "Aanmelden bij de webwinkel van IGS-Pharma",
      lines: [
        "U vroeg ons om hulp bij het aanmelden op de webwinkel van IGS-Pharma.",
        "Meld u aan met dit e-mailadres via de knop hieronder: u krijgt dan een code per e-mail. Wij vragen u nooit om een code of wachtwoord door te geven.",
        "Vroeg u hier niet om? Dan hoeft u niets te doen: er werd niets gewijzigd.",
      ],
      buttonText: "Aanmelden",
      buttonUrl: "{{link}}",
    },
    fr: {
      subject: "Se connecter à la boutique en ligne d'IGS-Pharma",
      lines: [
        "Vous nous avez demandé de l'aide pour vous connecter à la boutique en ligne d'IGS-Pharma.",
        "Connectez-vous avec cette adresse e-mail grâce au bouton ci-dessous : vous recevrez un code par e-mail. Nous ne vous demandons jamais de nous communiquer un code ou un mot de passe.",
        "Vous n'avez rien demandé ? Vous n'avez rien à faire : rien n'a été modifié.",
      ],
      buttonText: "Se connecter",
      buttonUrl: "{{link}}",
    },
    de: {
      subject: "Anmelden im Webshop von IGS-Pharma",
      lines: [
        "Sie haben uns um Hilfe bei der Anmeldung im Webshop von IGS-Pharma gebeten.",
        "Melden Sie sich mit dieser E-Mail-Adresse über die Schaltfläche unten an: Sie erhalten dann einen Code per E-Mail. Wir bitten Sie nie, uns einen Code oder ein Passwort mitzuteilen.",
        "Sie haben nichts angefragt? Dann müssen Sie nichts tun: Es wurde nichts geändert.",
      ],
      buttonText: "Anmelden",
      buttonUrl: "{{link}}",
    },
    en: {
      subject: "Signing in to the IGS-Pharma webshop",
      lines: [
        "You asked us for help signing in to the IGS-Pharma webshop.",
        "Sign in with this e-mail address with the button below: you then get a code by e-mail. We never ask you to tell us a code or a password.",
        "Did not ask for this? You do not need to do anything: nothing was changed.",
      ],
      buttonText: "Sign in",
      buttonUrl: "{{link}}",
    },
  }),

  staff_enrol_code: mail({
    nl: {
      subject: "Uw code om een passkey in te stellen voor de IGS-Pharma back-office",
      noGreeting: true,
      lines: [
        "U stelt een passkey in om u aan te melden bij de back-office van IGS-Pharma. Uw code is:",
        "{{code}}",
        "De code werkt 10 minuten en één keer, en dient alleen om een passkey toe te voegen. Geef hem aan niemand: IGS-Pharma vraagt er nooit om.",
        "Was u dit niet? Meld het aan de eigenaar van de apotheek. Zonder de code kan niemand een passkey toevoegen.",
      ],
    },
    fr: {
      subject: "Votre code pour configurer une clé d'accès pour le back-office IGS-Pharma",
      noGreeting: true,
      lines: [
        "Vous configurez une clé d'accès pour vous connecter au back-office d'IGS-Pharma. Votre code est :",
        "{{code}}",
        "Il est valable 10 minutes et une seule fois, et sert uniquement à ajouter une clé d'accès. Ne le communiquez à personne : IGS-Pharma ne vous le demandera jamais.",
        "Ce n'était pas vous ? Prévenez le titulaire de la pharmacie. Sans le code, personne ne peut ajouter de clé d'accès.",
      ],
    },
    de: {
      subject: "Ihr Code zum Einrichten eines Passkeys für das IGS-Pharma Back-Office",
      noGreeting: true,
      lines: [
        "Sie richten einen Passkey für die Anmeldung im Back-Office von IGS-Pharma ein. Ihr Code lautet:",
        "{{code}}",
        "Er gilt 10 Minuten und nur einmal und dient nur zum Hinzufügen eines Passkeys. Geben Sie ihn niemandem weiter: IGS-Pharma fragt nie danach.",
        "Waren Sie das nicht? Informieren Sie die Inhaberin oder den Inhaber der Apotheke. Ohne den Code kann niemand einen Passkey hinzufügen.",
      ],
    },
    en: {
      subject: "Your code to set up a passkey for the IGS-Pharma back-office",
      noGreeting: true,
      lines: [
        "You are setting up a passkey to sign in to the IGS-Pharma back-office. Your code is:",
        "{{code}}",
        "It works for 10 minutes and only once, and can only add a passkey. Never share it: IGS-Pharma will never ask you for it.",
        "Was it not you? Tell the pharmacy's owner. Nobody can add a passkey without the code.",
      ],
    },
  }),

  order_received: mail({
    nl: {
      subject: "We hebben uw bestelling {{reference}} ontvangen",
      heading: "Bedankt voor uw bestelling",
      lines: [
        "We hebben uw bestelling **{{reference}}** en uw betaling ontvangen.",
        "De apotheek controleert nu uw bestelling. We laten u weten wanneer ze klaar is om af te halen of wanneer ze verzonden is.",
      ],
    },
    fr: {
      subject: "Nous avons reçu votre commande {{reference}}",
      heading: "Merci pour votre commande",
      lines: [
        "Nous avons reçu votre commande **{{reference}}** et votre paiement.",
        "La pharmacie vérifie maintenant votre commande. Nous vous préviendrons quand elle sera prête à être retirée ou quand elle aura été expédiée.",
      ],
    },
    de: {
      subject: "Wir haben Ihre Bestellung {{reference}} erhalten",
      heading: "Vielen Dank für Ihre Bestellung",
      lines: [
        "Wir haben Ihre Bestellung **{{reference}}** und Ihre Zahlung erhalten.",
        "Die Apotheke prüft jetzt Ihre Bestellung. Wir benachrichtigen Sie, sobald sie zur Abholung bereitliegt oder versandt wurde.",
      ],
    },
    en: {
      subject: "We have received your order {{reference}}",
      heading: "Thank you for your order",
      lines: [
        "We have received your order **{{reference}}** and your payment.",
        "The pharmacy is now checking your order. We will let you know when you can collect it or when it has been shipped.",
      ],
    },
  }),

  order_payment_failed: mail({
    nl: {
      subject: "De betaling van uw bestelling {{reference}} is niet gelukt",
      heading: "Uw betaling is niet gelukt",
      lines: [
        "De betaling van uw bestelling **{{reference}}** is niet gelukt of werd afgebroken. Daarom is de bestelling geannuleerd. Er werd niets aangerekend.",
        "Uw producten staan nog in uw winkelmandje: u kunt opnieuw afrekenen wanneer u wilt.",
        "Lukt het niet? Neem gerust contact op met de apotheek.",
      ],
      buttonText: "Naar mijn winkelmandje",
      buttonUrl: "/nl/cart",
    },
    fr: {
      subject: "Le paiement de votre commande {{reference}} n'a pas abouti",
      heading: "Votre paiement n'a pas abouti",
      lines: [
        "Le paiement de votre commande **{{reference}}** n'a pas abouti ou a été interrompu. La commande a donc été annulée. Rien ne vous a été facturé.",
        "Vos produits sont toujours dans votre panier : vous pouvez repasser commande quand vous le souhaitez.",
        "Un souci ? N'hésitez pas à contacter la pharmacie.",
      ],
      buttonText: "Voir mon panier",
      buttonUrl: "/fr/cart",
    },
    de: {
      subject: "Die Zahlung Ihrer Bestellung {{reference}} ist fehlgeschlagen",
      heading: "Ihre Zahlung ist fehlgeschlagen",
      lines: [
        "Die Zahlung Ihrer Bestellung **{{reference}}** ist fehlgeschlagen oder wurde abgebrochen. Die Bestellung wurde daher storniert. Es wurde nichts berechnet.",
        "Ihre Produkte liegen noch in Ihrem Warenkorb: Sie können jederzeit erneut zur Kasse gehen.",
        "Klappt es nicht? Wenden Sie sich gern an die Apotheke.",
      ],
      buttonText: "Zum Warenkorb",
      buttonUrl: "/de/cart",
    },
    en: {
      subject: "The payment for your order {{reference}} did not go through",
      heading: "Your payment did not go through",
      lines: [
        "The payment for your order **{{reference}}** failed or was cancelled, so the order has been cancelled. Nothing was charged.",
        "Your products are still in your cart: you can check out again whenever you like.",
        "Having trouble? Feel free to contact the pharmacy.",
      ],
      buttonText: "Go to my cart",
      buttonUrl: "/en/cart",
    },
  }),

  order_stock_short: mail({
    nl: {
      subject: "Uw bestelling {{reference}}: een product is niet beschikbaar",
      lines: [
        "We hebben uw betaling voor bestelling **{{reference}}** ontvangen, maar een of meer producten zijn op dit moment niet beschikbaar.",
        "Ons apotheekteam bekijkt uw bestelling en neemt contact met u op over de volgende stappen.",
      ],
    },
    fr: {
      subject: "Votre commande {{reference}} : un produit n'est pas disponible",
      lines: [
        "Nous avons reçu votre paiement pour la commande **{{reference}}**, mais un ou plusieurs produits ne sont pas disponibles pour le moment.",
        "Notre équipe de la pharmacie examine votre commande et vous contactera pour la suite.",
      ],
    },
    de: {
      subject: "Ihre Bestellung {{reference}}: ein Produkt ist nicht verfügbar",
      lines: [
        "Wir haben Ihre Zahlung für die Bestellung **{{reference}}** erhalten, aber ein oder mehrere Produkte sind derzeit nicht verfügbar.",
        "Unser Apothekenteam prüft Ihre Bestellung und meldet sich bei Ihnen zu den nächsten Schritten.",
      ],
    },
    en: {
      subject: "Your order {{reference}}: an item is unavailable",
      lines: [
        "We have received your payment for order **{{reference}}**, but one or more items in your order are currently unavailable.",
        "Our pharmacy team is reviewing the order and will contact you about the next steps.",
      ],
    },
  }),

  order_ready_for_pickup: mail({
    nl: {
      subject: "Uw bestelling {{reference}} ligt klaar",
      heading: "Uw bestelling ligt klaar",
      lines: [
        "Uw bestelling **{{reference}}** is door de apotheek gecontroleerd en ligt klaar om af te halen.",
        "Vermeld uw bestelnummer wanneer u ze komt afhalen.",
      ],
    },
    fr: {
      subject: "Votre commande {{reference}} est prête",
      heading: "Votre commande est prête",
      lines: [
        "Votre commande **{{reference}}** a été vérifiée par la pharmacie et est prête à être retirée.",
        "Mentionnez votre numéro de commande lorsque vous venez la retirer.",
      ],
    },
    de: {
      subject: "Ihre Bestellung {{reference}} liegt bereit",
      heading: "Ihre Bestellung liegt bereit",
      lines: [
        "Ihre Bestellung **{{reference}}** wurde von der Apotheke geprüft und liegt zur Abholung bereit.",
        "Nennen Sie bei der Abholung bitte Ihre Bestellnummer.",
      ],
    },
    en: {
      subject: "Your order {{reference}} is ready",
      heading: "Your order is ready",
      lines: [
        "Your order **{{reference}}** has been checked by the pharmacy and is ready for collection.",
        "Please mention your order number when you collect it.",
      ],
    },
  }),

  order_shipped: mail({
    nl: {
      subject: "Uw bestelling {{reference}} is onderweg",
      heading: "Uw bestelling is onderweg",
      lines: [
        "Uw bestelling **{{reference}}** is door de apotheek gecontroleerd, verpakt en aan de vervoerder overhandigd.",
        "De vervoerder levert het pakje op het adres dat u bij de bestelling opgaf.",
      ],
      buttonText: "Volg uw pakje",
      buttonUrl: "{{tracking_link}}",
    },
    fr: {
      subject: "Votre commande {{reference}} est en route",
      heading: "Votre commande est en route",
      lines: [
        "Votre commande **{{reference}}** a été vérifiée par la pharmacie, emballée et remise au transporteur.",
        "Le transporteur livrera le colis à l'adresse indiquée lors de votre commande.",
      ],
      buttonText: "Suivre votre colis",
      buttonUrl: "{{tracking_link}}",
    },
    de: {
      subject: "Ihre Bestellung {{reference}} ist unterwegs",
      heading: "Ihre Bestellung ist unterwegs",
      lines: [
        "Ihre Bestellung **{{reference}}** wurde von der Apotheke geprüft, verpackt und dem Paketdienst übergeben.",
        "Der Paketdienst liefert das Paket an die Adresse, die Sie bei der Bestellung angegeben haben.",
      ],
      buttonText: "Ihr Paket verfolgen",
      buttonUrl: "{{tracking_link}}",
    },
    en: {
      subject: "Your order {{reference}} is on its way",
      heading: "Your order is on its way",
      lines: [
        "Your order **{{reference}}** has been checked by the pharmacy, packed and handed to the carrier.",
        "The carrier will deliver the parcel to the address you gave with your order.",
      ],
      buttonText: "Track your parcel",
      buttonUrl: "{{tracking_link}}",
    },
  }),

  order_refund_initiated: mail({
    nl: {
      subject: "Uw bestelling {{reference}} is geannuleerd",
      lines: [
        "Uw bestelling **{{reference}}** kon niet worden uitgevoerd. We hebben de bestelling geannuleerd en een terugbetaling van **{{amount}}** naar uw oorspronkelijke betaalmethode in gang gezet.",
        "U krijgt nog een bericht zodra de terugbetaling is uitgevoerd.",
      ],
    },
    fr: {
      subject: "Votre commande {{reference}} a été annulée",
      lines: [
        "Votre commande **{{reference}}** n'a pas pu être traitée. Nous avons annulé la commande et lancé le remboursement de **{{amount}}** sur votre moyen de paiement d'origine.",
        "Vous recevrez un autre message dès que le remboursement aura été effectué.",
      ],
    },
    de: {
      subject: "Ihre Bestellung {{reference}} wurde storniert",
      lines: [
        "Ihre Bestellung **{{reference}}** konnte nicht ausgeführt werden. Wir haben die Bestellung storniert und eine Erstattung von **{{amount}}** auf Ihr ursprüngliches Zahlungsmittel veranlasst.",
        "Sie erhalten eine weitere Nachricht, sobald die Erstattung ausgeführt wurde.",
      ],
    },
    en: {
      subject: "Your order {{reference}} has been cancelled",
      lines: [
        "Your order **{{reference}}** could not be fulfilled. We have cancelled the order and initiated a refund of **{{amount}}** to your original payment method.",
        "You will receive another message once the refund has been completed.",
      ],
    },
  }),

  order_refund_completed: mail({
    nl: {
      subject: "Terugbetaling voor bestelling {{reference}} uitgevoerd",
      lines: [
        "De terugbetaling van **{{amount}}** voor uw bestelling **{{reference}}** is uitgevoerd.",
        "Afhankelijk van uw bank kan het enkele dagen duren voordat het bedrag op uw rekening staat.",
      ],
    },
    fr: {
      subject: "Remboursement de la commande {{reference}} effectué",
      lines: [
        "Le remboursement de **{{amount}}** pour votre commande **{{reference}}** a été effectué.",
        "Selon votre banque, quelques jours peuvent être nécessaires avant que le montant apparaisse sur votre compte.",
      ],
    },
    de: {
      subject: "Erstattung für Bestellung {{reference}} ausgeführt",
      lines: [
        "Die Erstattung von **{{amount}}** für Ihre Bestellung **{{reference}}** wurde ausgeführt.",
        "Je nach Bank kann es einige Tage dauern, bis der Betrag auf Ihrem Konto erscheint.",
      ],
    },
    en: {
      subject: "Refund for order {{reference}} completed",
      lines: [
        "The refund of **{{amount}}** for your order **{{reference}}** has been completed.",
        "Depending on your bank, it can take a few days before the amount appears on your account.",
      ],
    },
  }),

  order_recall_notice: mail({
    nl: {
      subject: "Belangrijke informatie over uw bestelling {{reference}}",
      heading: "Belangrijke informatie over uw bestelling",
      lines: [
        "We hebben belangrijke informatie over een product uit uw bestelling **{{reference}}**.",
        "Neem zo snel mogelijk contact op met de apotheek: we leggen u uit wat u moet doen.",
        "**Gebruik het product niet verder tot u met ons gesproken hebt.**",
      ],
    },
    fr: {
      subject: "Information importante sur votre commande {{reference}}",
      heading: "Information importante sur votre commande",
      lines: [
        "Nous avons une information importante au sujet d'un produit de votre commande **{{reference}}**.",
        "Contactez la pharmacie dès que possible : nous vous expliquerons ce qu'il faut faire.",
        "**N'utilisez plus le produit avant de nous avoir parlé.**",
      ],
    },
    de: {
      subject: "Wichtige Information zu Ihrer Bestellung {{reference}}",
      heading: "Wichtige Information zu Ihrer Bestellung",
      lines: [
        "Wir haben eine wichtige Information zu einem Produkt aus Ihrer Bestellung **{{reference}}**.",
        "Bitte wenden Sie sich so bald wie möglich an die Apotheke: Wir erklären Ihnen, was zu tun ist.",
        "**Verwenden Sie das Produkt nicht weiter, bevor Sie mit uns gesprochen haben.**",
      ],
    },
    en: {
      subject: "Important information about your order {{reference}}",
      heading: "Important information about your order",
      lines: [
        "We have important information about a product in your order **{{reference}}**.",
        "Please contact the pharmacy as soon as possible: we will explain what to do.",
        "**Do not use the product any further until you have spoken to us.**",
      ],
    },
  }),
};
