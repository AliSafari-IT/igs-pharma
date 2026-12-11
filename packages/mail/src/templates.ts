/**
 * The account mails (igs-pharma#114, D-044): plain text plus a simple HTML version, in the four
 * storefront languages. No images, no tracking, no health information, and nothing but the link the
 * person needs. Pure functions: nothing here sends or reads the environment.
 */
export const MAIL_LOCALES = ["nl", "fr", "de", "en"] as const;
export type MailLocale = (typeof MAIL_LOCALES)[number];

export const MAIL_TEMPLATES = [
  "verify_email",
  "reset_password",
  "account_exists",
  // customer sign-in with an e-mail code (CUSTOMER_AUTH_MODE=app-auth): to an address, in a language
  "sign_in_code",
  "register_code",
  "staff_enrol_code",
  // field intake (igs-pharma, back-office): staff invited this address to create a webshop account
  "customer_invited",
  // igs-pharma#279: staff sent a customer the way to sign in to the webshop again (Customers page)
  "customer_sign_in",
] as const;
export type MailTemplateName = (typeof MAIL_TEMPLATES)[number];

export interface MailData {
  /** The person's name, for the greeting. */
  readonly name: string;
  /** The link to follow; required by `verify_email` and `reset_password`, optional for an invitation. */
  readonly url?: string | undefined;
  /** The 6-digit code; required by `sign_in_code`, `register_code` and `staff_enrol_code`, never in the subject. */
  readonly code?: string | undefined;
}

export interface RenderedMail {
  readonly subject: string;
  readonly text: string;
  readonly html: string;
}

interface Copy {
  readonly subject: string;
  readonly greeting: (name: string) => string;
  readonly lines: readonly string[];
  /** Label of the link, when the template has one. */
  readonly action?: string;
  /** The link is shown when given, but the mail may go without it (an invitation). */
  readonly linkOptional?: true;
  /** The mail carries a 6-digit code (shown on its own line, after `lines`); it never goes without one. */
  readonly code?: true;
  readonly ignore: string;
  readonly signOff: string;
}

const GREET: Record<MailLocale, (name: string) => string> = {
  nl: (name) => `Dag ${name},`,
  fr: (name) => `Bonjour ${name},`,
  de: (name) => `Guten Tag ${name},`,
  en: (name) => `Hello ${name},`,
};
const SIGN: Record<MailLocale, string> = {
  nl: "Het team van IGS-Pharma",
  fr: "L'équipe d'IGS-Pharma",
  de: "Das Team von IGS-Pharma",
  en: "The IGS-Pharma team",
};
/** A mail with an optional link (shown when given). */
const linkMail = (
  copy: Record<MailLocale, Pick<Copy, "subject" | "lines" | "ignore">>,
  link?: Record<MailLocale, string>,
): Record<MailLocale, Copy> => {
  const out = {} as Record<MailLocale, Copy>;
  for (const locale of MAIL_LOCALES) {
    out[locale] = {
      ...copy[locale],
      greeting: GREET[locale],
      signOff: SIGN[locale],
      ...(link ? { action: link[locale], linkOptional: true as const } : {}),
    };
  }
  return out;
};

/**
 * The sign-in code mails (customer sign-in with `@asafarim/app-auth`). The code is the only secret in
 * them; it is never in the subject (a lock-screen preview shows subjects). No name: the address may
 * have no account yet (`register_code`), and a sign-in mail greets nobody either.
 */
const codeMail = (
  copy: Record<MailLocale, Pick<Copy, "subject" | "lines" | "ignore">>,
): Record<MailLocale, Copy> => {
  const out = {} as Record<MailLocale, Copy>;
  for (const locale of MAIL_LOCALES) {
    out[locale] = { ...copy[locale], greeting: GREET[locale], signOff: SIGN[locale], code: true };
  }
  return out;
};

const CODE_COPY = {
  sign_in_code: codeMail({
    nl: {
      subject: "Uw aanmeldcode voor IGS-Pharma",
      lines: [
        "U meldt zich aan bij de webwinkel van IGS-Pharma. Uw code is:",
        "De code werkt 10 minuten en één keer. Geef hem aan niemand: IGS-Pharma vraagt er nooit om.",
      ],
      ignore:
        "Was u dit niet? Dan kunt u deze e-mail negeren: zonder de code kan niemand zich aanmelden.",
    },
    fr: {
      subject: "Votre code de connexion IGS-Pharma",
      lines: [
        "Vous vous connectez à la boutique en ligne d'IGS-Pharma. Votre code est :",
        "Il est valable 10 minutes et une seule fois. Ne le communiquez à personne : IGS-Pharma ne vous le demandera jamais.",
      ],
      ignore:
        "Ce n'était pas vous ? Ignorez cet e-mail : sans le code, personne ne peut se connecter.",
    },
    de: {
      subject: "Ihr Anmeldecode für IGS-Pharma",
      lines: [
        "Sie melden sich im Webshop von IGS-Pharma an. Ihr Code lautet:",
        "Er gilt 10 Minuten und nur einmal. Geben Sie ihn niemandem weiter: IGS-Pharma fragt nie danach.",
      ],
      ignore:
        "Waren Sie das nicht? Dann ignorieren Sie diese E-Mail: Ohne den Code kann sich niemand anmelden.",
    },
    en: {
      subject: "Your IGS-Pharma sign-in code",
      lines: [
        "You are signing in to the IGS-Pharma webshop. Your code is:",
        "It works for 10 minutes and only once. Never share it: IGS-Pharma will never ask you for it.",
      ],
      ignore: "Was it not you? Ignore this e-mail: nobody can sign in without the code.",
    },
  }),
  register_code: codeMail({
    nl: {
      subject: "Bevestig uw e-mailadres voor IGS-Pharma",
      lines: [
        "U maakt een account aan bij de webwinkel van IGS-Pharma. Uw code is:",
        "De code werkt 10 minuten en één keer. Geef hem aan niemand: IGS-Pharma vraagt er nooit om.",
      ],
      ignore: "Was u dit niet? Dan kunt u deze e-mail negeren: er wordt geen account aangemaakt.",
    },
    fr: {
      subject: "Confirmez votre adresse e-mail pour IGS-Pharma",
      lines: [
        "Vous créez un compte sur la boutique en ligne d'IGS-Pharma. Votre code est :",
        "Il est valable 10 minutes et une seule fois. Ne le communiquez à personne : IGS-Pharma ne vous le demandera jamais.",
      ],
      ignore: "Ce n'était pas vous ? Ignorez cet e-mail : aucun compte ne sera créé.",
    },
    de: {
      subject: "Bestätigen Sie Ihre E-Mail-Adresse für IGS-Pharma",
      lines: [
        "Sie erstellen ein Konto im Webshop von IGS-Pharma. Ihr Code lautet:",
        "Er gilt 10 Minuten und nur einmal. Geben Sie ihn niemandem weiter: IGS-Pharma fragt nie danach.",
      ],
      ignore: "Waren Sie das nicht? Dann ignorieren Sie diese E-Mail: Es wird kein Konto erstellt.",
    },
    en: {
      subject: "Confirm your e-mail address for IGS-Pharma",
      lines: [
        "You are creating an account on the IGS-Pharma webshop. Your code is:",
        "It works for 10 minutes and only once. Never share it: IGS-Pharma will never ask you for it.",
      ],
      ignore: "Was it not you? Ignore this e-mail: no account will be created.",
    },
  }),
  // staff without a passkey (new, or after an owner's reset) set one up with this code (#254): the
  // back-office signs in with passkeys only, so the code can do nothing else
  staff_enrol_code: codeMail({
    nl: {
      subject: "Uw code om een passkey in te stellen voor de IGS-Pharma back-office",
      lines: [
        "U stelt een passkey in om u aan te melden bij de back-office van IGS-Pharma. Uw code is:",
        "De code werkt 10 minuten en één keer, en dient alleen om een passkey toe te voegen. Geef hem aan niemand: IGS-Pharma vraagt er nooit om.",
      ],
      ignore:
        "Was u dit niet? Meld het aan de eigenaar van de apotheek. Zonder de code kan niemand een passkey toevoegen.",
    },
    fr: {
      subject: "Votre code pour configurer une clé d'accès pour le back-office IGS-Pharma",
      lines: [
        "Vous configurez une clé d'accès pour vous connecter au back-office d'IGS-Pharma. Votre code est :",
        "Il est valable 10 minutes et une seule fois, et sert uniquement à ajouter une clé d'accès. Ne le communiquez à personne : IGS-Pharma ne vous le demandera jamais.",
      ],
      ignore:
        "Ce n'était pas vous ? Prévenez le titulaire de la pharmacie. Sans le code, personne ne peut ajouter de clé d'accès.",
    },
    de: {
      subject: "Ihr Code zum Einrichten eines Passkeys für das IGS-Pharma Back-Office",
      lines: [
        "Sie richten einen Passkey für die Anmeldung im Back-Office von IGS-Pharma ein. Ihr Code lautet:",
        "Er gilt 10 Minuten und nur einmal und dient nur zum Hinzufügen eines Passkeys. Geben Sie ihn niemandem weiter: IGS-Pharma fragt nie danach.",
      ],
      ignore:
        "Waren Sie das nicht? Informieren Sie die Inhaberin oder den Inhaber der Apotheke. Ohne den Code kann niemand einen Passkey hinzufügen.",
    },
    en: {
      subject: "Your code to set up a passkey for the IGS-Pharma back-office",
      lines: [
        "You are setting up a passkey to sign in to the IGS-Pharma back-office. Your code is:",
        "It works for 10 minutes and only once, and can only add a passkey. Never share it: IGS-Pharma will never ask you for it.",
      ],
      ignore:
        "Was it not you? Tell the pharmacy's owner. Nobody can add a passkey without the code.",
    },
  }),
} satisfies Record<"sign_in_code" | "register_code" | "staff_enrol_code", Record<MailLocale, Copy>>;

/**
 * Field intake: a member of staff (at the counter or on the phone) invited this address to create a
 * webshop account. No token and no name (there is no account yet): the person signs up with THIS
 * address and confirms it themselves. The link is the storefront's sign-up page.
 */
const INTAKE_COPY = {
  customer_invited: linkMail(
    {
      nl: {
        subject: "Uw account bij de webwinkel van IGS-Pharma",
        lines: [
          "U vroeg ons in de apotheek of aan de telefoon om een account voor de webwinkel van IGS-Pharma.",
          "Maak het aan met dit e-mailadres en volg dan de instructies in de volgende e-mail om het te bevestigen. Wij maken geen account aan zonder u, en we vragen u nooit om een code of wachtwoord door te geven.",
        ],
        ignore:
          "Vroeg u hier niet om? Dan hoeft u niets te doen: er wordt geen account aangemaakt.",
      },
      fr: {
        subject: "Votre compte sur la boutique en ligne d'IGS-Pharma",
        lines: [
          "Vous nous avez demandé, à la pharmacie ou par téléphone, un compte pour la boutique en ligne d'IGS-Pharma.",
          "Créez-le avec cette adresse e-mail, puis suivez les instructions de l'e-mail suivant pour la confirmer. Nous ne créons aucun compte sans vous et ne vous demandons jamais de nous communiquer un code ou un mot de passe.",
        ],
        ignore: "Vous n'avez rien demandé ? Vous n'avez rien à faire : aucun compte ne sera créé.",
      },
      de: {
        subject: "Ihr Konto im Webshop von IGS-Pharma",
        lines: [
          "Sie haben uns in der Apotheke oder am Telefon um ein Konto für den Webshop von IGS-Pharma gebeten.",
          "Erstellen Sie es mit dieser E-Mail-Adresse und folgen Sie dann den Anweisungen in der nächsten E-Mail, um sie zu bestätigen. Wir erstellen kein Konto ohne Sie und bitten Sie nie, uns einen Code oder ein Passwort mitzuteilen.",
        ],
        ignore:
          "Sie haben nichts angefragt? Dann müssen Sie nichts tun: Es wird kein Konto erstellt.",
      },
      en: {
        subject: "Your account on the IGS-Pharma webshop",
        lines: [
          "You asked us, at the pharmacy or on the phone, for an account on the IGS-Pharma webshop.",
          "Create it with this e-mail address, then follow the instructions in the next e-mail to confirm it. We never create an account without you, and we never ask you to tell us a code or a password.",
        ],
        ignore: "Did not ask for this? You do not need to do anything: no account is created.",
      },
    },
    {
      nl: "Account aanmaken",
      fr: "Créer un compte",
      de: "Konto erstellen",
      en: "Create an account",
    },
  ),
  /**
   * igs-pharma#279: staff on the Customers page sent an existing customer the way back into their
   * account (they could not find the confirmation mail, or forgot how to sign in). The link opens the
   * webshop's sign-in page; the person signs in themselves, nothing is done for them.
   */
  customer_sign_in: linkMail(
    {
      nl: {
        subject: "Aanmelden bij de webwinkel van IGS-Pharma",
        lines: [
          "U vroeg ons om hulp bij het aanmelden op de webwinkel van IGS-Pharma.",
          "Meld u aan met dit e-mailadres via de onderstaande link: u krijgt dan een code per e-mail. Wij vragen u nooit om een code of wachtwoord door te geven.",
        ],
        ignore: "Vroeg u hier niet om? Dan hoeft u niets te doen: er werd niets gewijzigd.",
      },
      fr: {
        subject: "Se connecter à la boutique en ligne d'IGS-Pharma",
        lines: [
          "Vous nous avez demandé de l'aide pour vous connecter à la boutique en ligne d'IGS-Pharma.",
          "Connectez-vous avec cette adresse e-mail grâce au lien ci-dessous : vous recevrez un code par e-mail. Nous ne vous demandons jamais de nous communiquer un code ou un mot de passe.",
        ],
        ignore: "Vous n'avez rien demandé ? Vous n'avez rien à faire : rien n'a été modifié.",
      },
      de: {
        subject: "Anmelden im Webshop von IGS-Pharma",
        lines: [
          "Sie haben uns um Hilfe bei der Anmeldung im Webshop von IGS-Pharma gebeten.",
          "Melden Sie sich mit dieser E-Mail-Adresse über den Link unten an: Sie erhalten dann einen Code per E-Mail. Wir bitten Sie nie, uns einen Code oder ein Passwort mitzuteilen.",
        ],
        ignore: "Sie haben nichts angefragt? Dann müssen Sie nichts tun: Es wurde nichts geändert.",
      },
      en: {
        subject: "Signing in to the IGS-Pharma webshop",
        lines: [
          "You asked us for help signing in to the IGS-Pharma webshop.",
          "Sign in with this e-mail address through the link below: you then get a code by e-mail. We never ask you to tell us a code or a password.",
        ],
        ignore: "Did not ask for this? You do not need to do anything: nothing was changed.",
      },
    },
    { nl: "Aanmelden", fr: "Se connecter", de: "Anmelden", en: "Sign in" },
  ),
} satisfies Record<"customer_invited" | "customer_sign_in", Record<MailLocale, Copy>>;

const COPY: Record<MailTemplateName, Record<MailLocale, Copy>> = {
  ...CODE_COPY,
  ...INTAKE_COPY,
  verify_email: {
    nl: {
      subject: "Bevestig uw e-mailadres",
      greeting: (name) => `Dag ${name},`,
      lines: [
        "Bedankt voor het aanmaken van uw account bij IGS-Pharma.",
        "Bevestig uw e-mailadres met de onderstaande link. De link is 24 uur geldig.",
      ],
      action: "E-mailadres bevestigen",
      ignore: "Heeft u dit niet zelf gevraagd? Dan kunt u deze e-mail negeren.",
      signOff: "Het team van IGS-Pharma",
    },
    fr: {
      subject: "Confirmez votre adresse e-mail",
      greeting: (name) => `Bonjour ${name},`,
      lines: [
        "Merci d'avoir créé votre compte chez IGS-Pharma.",
        "Confirmez votre adresse e-mail avec le lien ci-dessous. Le lien est valable 24 heures.",
      ],
      action: "Confirmer l'adresse e-mail",
      ignore: "Vous n'êtes pas à l'origine de cette demande ? Vous pouvez ignorer cet e-mail.",
      signOff: "L'équipe d'IGS-Pharma",
    },
    de: {
      subject: "Bestätigen Sie Ihre E-Mail-Adresse",
      greeting: (name) => `Guten Tag ${name},`,
      lines: [
        "Vielen Dank für die Erstellung Ihres Kontos bei IGS-Pharma.",
        "Bestätigen Sie Ihre E-Mail-Adresse über den folgenden Link. Der Link ist 24 Stunden gültig.",
      ],
      action: "E-Mail-Adresse bestätigen",
      ignore: "Sie haben das nicht selbst veranlasst? Dann können Sie diese E-Mail ignorieren.",
      signOff: "Das Team von IGS-Pharma",
    },
    en: {
      subject: "Confirm your e-mail address",
      greeting: (name) => `Hello ${name},`,
      lines: [
        "Thank you for creating your IGS-Pharma account.",
        "Confirm your e-mail address with the link below. The link is valid for 24 hours.",
      ],
      action: "Confirm e-mail address",
      ignore: "Did not ask for this? You can ignore this e-mail.",
      signOff: "The IGS-Pharma team",
    },
  },
  reset_password: {
    nl: {
      subject: "Stel een nieuw wachtwoord in",
      greeting: (name) => `Dag ${name},`,
      lines: [
        "Er werd gevraagd om het wachtwoord van uw IGS-Pharma-account opnieuw in te stellen.",
        "Kies een nieuw wachtwoord met de onderstaande link. De link is 1 uur geldig.",
      ],
      action: "Nieuw wachtwoord kiezen",
      ignore:
        "Heeft u dit niet zelf gevraagd? Negeer deze e-mail: uw wachtwoord blijft ongewijzigd.",
      signOff: "Het team van IGS-Pharma",
    },
    fr: {
      subject: "Choisissez un nouveau mot de passe",
      greeting: (name) => `Bonjour ${name},`,
      lines: [
        "La réinitialisation du mot de passe de votre compte IGS-Pharma a été demandée.",
        "Choisissez un nouveau mot de passe avec le lien ci-dessous. Le lien est valable 1 heure.",
      ],
      action: "Choisir un nouveau mot de passe",
      ignore:
        "Vous n'êtes pas à l'origine de cette demande ? Ignorez cet e-mail : votre mot de passe reste inchangé.",
      signOff: "L'équipe d'IGS-Pharma",
    },
    de: {
      subject: "Neues Passwort festlegen",
      greeting: (name) => `Guten Tag ${name},`,
      lines: [
        "Für Ihr IGS-Pharma-Konto wurde das Zurücksetzen des Passworts angefordert.",
        "Legen Sie über den folgenden Link ein neues Passwort fest. Der Link ist 1 Stunde gültig.",
      ],
      action: "Neues Passwort festlegen",
      ignore:
        "Sie haben das nicht selbst veranlasst? Ignorieren Sie diese E-Mail: Ihr Passwort bleibt unverändert.",
      signOff: "Das Team von IGS-Pharma",
    },
    en: {
      subject: "Choose a new password",
      greeting: (name) => `Hello ${name},`,
      lines: [
        "A password reset was requested for your IGS-Pharma account.",
        "Choose a new password with the link below. The link is valid for 1 hour.",
      ],
      action: "Choose a new password",
      ignore: "Did not ask for this? Ignore this e-mail: your password stays as it is.",
      signOff: "The IGS-Pharma team",
    },
  },
  account_exists: {
    nl: {
      subject: "U heeft al een account",
      greeting: (name) => `Dag ${name},`,
      lines: [
        "Iemand probeerde een account aan te maken met dit e-mailadres, maar u heeft al een account bij IGS-Pharma.",
        "Was u dat zelf? Meld u dan aan op de webwinkel, of kies 'Wachtwoord vergeten' als u uw wachtwoord niet meer weet.",
      ],
      ignore: "Was u dat niet? Dan hoeft u niets te doen: er werd niets gewijzigd.",
      signOff: "Het team van IGS-Pharma",
    },
    fr: {
      subject: "Vous avez déjà un compte",
      greeting: (name) => `Bonjour ${name},`,
      lines: [
        "Quelqu'un a essayé de créer un compte avec cette adresse e-mail, mais vous avez déjà un compte chez IGS-Pharma.",
        "C'était vous ? Connectez-vous sur la boutique en ligne, ou choisissez « Mot de passe oublié » si vous ne vous en souvenez plus.",
      ],
      ignore: "Ce n'était pas vous ? Vous n'avez rien à faire : rien n'a été modifié.",
      signOff: "L'équipe d'IGS-Pharma",
    },
    de: {
      subject: "Sie haben bereits ein Konto",
      greeting: (name) => `Guten Tag ${name},`,
      lines: [
        "Jemand hat versucht, mit dieser E-Mail-Adresse ein Konto zu erstellen, aber Sie haben bereits ein Konto bei IGS-Pharma.",
        "Waren Sie das? Melden Sie sich im Webshop an oder wählen Sie „Passwort vergessen“, falls Sie Ihr Passwort nicht mehr wissen.",
      ],
      ignore: "Waren Sie das nicht? Dann müssen Sie nichts tun: Es wurde nichts geändert.",
      signOff: "Das Team von IGS-Pharma",
    },
    en: {
      subject: "You already have an account",
      greeting: (name) => `Hello ${name},`,
      lines: [
        "Someone tried to create an account with this e-mail address, but you already have an IGS-Pharma account.",
        "Was that you? Sign in on the webshop, or choose “Forgot password” if you no longer know your password.",
      ],
      ignore: "Was it not you? You do not need to do anything: nothing was changed.",
      signOff: "The IGS-Pharma team",
    },
  },
};

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const escapeHtml = (value: string): string => value.replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);

/** Strips line breaks from a header-ish value (a name never starts a new line in the greeting). */
const oneLine = (value: string): string => value.replace(/[\r\n]+/g, " ").trim();

export const isMailLocale = (value: string): value is MailLocale =>
  (MAIL_LOCALES as readonly string[]).includes(value);

/**
 * The subject, plain text and HTML of one mail. An unknown locale falls back to Dutch (the default
 * language of the shop). A template that needs a link throws without one: a mail with a missing link
 * must never go out.
 */
export function renderMail(
  template: MailTemplateName,
  locale: string,
  data: MailData,
): RenderedMail {
  const language = isMailLocale(locale) ? locale : "nl";
  const copy = COPY[template][language];
  if (copy.action && !copy.linkOptional && !data.url) {
    throw new Error(`mail.link_missing: template ${template}`);
  }
  // a code mail without a well-formed code must never go out
  const code = copy.code ? data.code : undefined;
  if (copy.code && !(code && /^[0-9]{6}$/.test(code))) {
    throw new Error(`mail.code_missing: template ${template}`);
  }
  const lines = copy.lines;
  const name = oneLine(data.name) || "";
  const greeting = copy.greeting(name).replace(/\s+,/, ",");

  const text = [
    greeting,
    "",
    ...lines.flatMap((line, i) => (code && i === 0 ? [line, "", code, ""] : [line, ""])),
    ...(copy.action && data.url ? [`${copy.action}: ${data.url}`, ""] : []),
    copy.ignore,
    "",
    copy.signOff,
    "",
  ].join("\n");

  const html = [
    "<!doctype html>",
    '<html><body style="font-family: Arial, Helvetica, sans-serif; line-height: 1.5; color: #1a1a1a;">',
    `<p>${escapeHtml(greeting)}</p>`,
    ...lines.flatMap((line, i) => [
      `<p>${escapeHtml(line)}</p>`,
      ...(code && i === 0
        ? [`<p style="font-size: 28px; font-weight: bold; letter-spacing: 6px;">${code}</p>`]
        : []),
    ]),
    ...(copy.action && data.url
      ? [`<p><a href="${escapeHtml(data.url)}">${escapeHtml(copy.action)}</a></p>`]
      : []),
    `<p>${escapeHtml(copy.ignore)}</p>`,
    `<p>${escapeHtml(copy.signOff)}</p>`,
    "</body></html>",
  ].join("\n");

  return { subject: copy.subject, text, html };
}
