import type { BadgeVariant } from "@igs/ui";

/**
 * What the Field intake page says (the back-office is English-only, D-006): the states of an intake,
 * the languages of the invitation mail, the form's own checks and the answers after a submit. Pure,
 * so the page, the form and the tests share one wording.
 */

/** Mirrors `FieldIntakeState` of `@igs/module-identity` (spelled out so this file stays DB-free). */
export type IntakeState = "invited" | "expired" | "activated" | "existing" | "cancelled";

export const INTAKE_STATE_ORDER: readonly IntakeState[] = [
  "invited",
  "activated",
  "existing",
  "expired",
  "cancelled",
];

export const INTAKE_STATE_LABELS: Record<
  IntakeState,
  { readonly label: string; readonly badge: BadgeVariant; readonly help: string }
> = {
  invited: {
    label: "Invited",
    badge: "primary",
    help: "The mail went out. Waiting for them to sign up with this address.",
  },
  activated: {
    label: "Signed up",
    badge: "success",
    help: "They created their account with this address and confirmed it.",
  },
  existing: {
    label: "Already a customer",
    badge: "neutral",
    help: "This address already had an account, so no invitation mail was sent.",
  },
  expired: {
    label: "Expired",
    badge: "amber",
    help: "No sign-up within 30 days. Send it again if they still want an account.",
  },
  cancelled: {
    label: "Cancelled",
    badge: "neutral",
    help: "Withdrawn by staff. The address is no longer kept.",
  },
};

/** The languages the invitation mail can be in, as the form offers them. */
export const INTAKE_LOCALES = ["nl", "fr", "de", "en"] as const;
export type IntakeLocale = (typeof INTAKE_LOCALES)[number];

export const INTAKE_LOCALE_LABELS: Record<IntakeLocale, string> = {
  nl: "Dutch",
  fr: "French",
  de: "German",
  en: "English",
};

export const isIntakeLocale = (value: string): value is IntakeLocale =>
  (INTAKE_LOCALES as readonly string[]).includes(value);

/** The storefront page the invitation links to, in the person's language. */
export const signUpPath = (locale: IntakeLocale) => `/${locale}/account/sign-up`;
export const earlyAccessPath = (locale: IntakeLocale) => `/${locale}/early-access`;

/** The longest note (mirrors `FIELD_INTAKE_NOTE_MAX`). */
export const INTAKE_NOTE_MAX = 200;

export interface IntakeFormValues {
  readonly email: string;
  readonly locale: string;
  readonly note: string;
}

export type IntakeFormErrors = Partial<Record<keyof IntakeFormValues, string>>;

// a pragmatic shape check for the form; the server validates again (zod `email()`)
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The form's own checks, before anything is sent. An empty object: good to go. */
export function checkIntakeForm(values: IntakeFormValues): IntakeFormErrors {
  const errors: { -readonly [K in keyof IntakeFormValues]?: string } = {};
  const email = values.email.trim();
  if (!email) errors.email = "Enter their e-mail address: the invitation goes there.";
  else if (email.length > 254 || !EMAIL.test(email))
    errors.email = "That doesn't look like an e-mail address. Check it with them.";
  if (!isIntakeLocale(values.locale)) errors.locale = "Choose the language of the mail.";
  if (values.note.trim().length > INTAKE_NOTE_MAX)
    errors.note = `Keep the note under ${INTAKE_NOTE_MAX} characters.`;
  return errors;
}

/** What the form says after a successful submit. */
export function intakeOutcomeMessage(
  outcome: "invited" | "renewed" | "existing",
  earlyAccess: boolean,
  /** The shop is open for them right now (a confirmed, active account). */
  earlyAccessNow = false,
): string {
  switch (outcome) {
    case "invited":
      return earlyAccess
        ? "Invitation sent. Once they confirm this address, they can see the shop before launch."
        : "Invitation sent. They create their account with the link in the mail.";
    case "renewed":
      return "They were already invited: the mail was sent again and they have 30 more days.";
    case "existing":
      if (!earlyAccess) {
        return "This address already has an account. No mail was sent: they can sign in with it.";
      }
      return earlyAccessNow
        ? "This address already has an account. No invitation was needed; they can now see the shop before launch."
        : "This address already has an account that cannot sign in right now. An early-access invitation was sent; the shop opens for them once their account is active again.";
  }
}

/** "3 sent" style detail for the expanded row. */
export const sendCountLabel = (count: number) =>
  count === 0 ? "No mail sent" : count === 1 ? "Sent once" : `Sent ${count} times`;

/** How many the list asks the server for, and how many more one click on "Show more" adds. */
export const INTAKE_PAGE_LIMIT = 25;

/** The largest list the page asks for (the query allows 500). */
export const INTAKE_LIMIT_MAX = 500;

/**
 * The list's state and size from the page's search params: an unknown state is "all", a limit is
 * rounded into [{@link INTAKE_PAGE_LIMIT}, {@link INTAKE_LIMIT_MAX}].
 */
export function intakeListParams(params: Readonly<Record<string, string | string[] | undefined>>): {
  readonly state: IntakeState | "all";
  readonly limit: number;
} {
  const state = params["state"];
  const limit = Number(params["limit"]);
  return {
    state:
      typeof state === "string" && (INTAKE_STATE_ORDER as readonly string[]).includes(state)
        ? (state as IntakeState)
        : "all",
    limit: Number.isInteger(limit)
      ? Math.min(Math.max(limit, INTAKE_PAGE_LIMIT), INTAKE_LIMIT_MAX)
      : INTAKE_PAGE_LIMIT,
  };
}
