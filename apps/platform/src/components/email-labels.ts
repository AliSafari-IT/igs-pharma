import type { BadgeVariant } from "@igs/ui";

/**
 * The English text staff see in the e-mail centre (igs-pharma#298); the kernel carries codes only
 * (D-006).
 */
export type EmailCategoryKey = "system" | "service" | "promotional" | "newsletter";

export const CATEGORY_LABELS: Record<EmailCategoryKey, string> = {
  system: "Automatic",
  service: "Service notice",
  promotional: "Promotion",
  newsletter: "Newsletter",
};

export const CATEGORY_BADGE: Record<EmailCategoryKey, BadgeVariant> = {
  system: "primary",
  service: "neutral",
  promotional: "amber",
  newsletter: "success",
};

export const CATEGORY_HINTS: Record<EmailCategoryKey, string> = {
  system:
    "Sent by the shop itself when something happens (a new account gets the welcome mail). Edit the words or switch it off; you don't send it by hand.",
  service:
    "Information every customer should get, whatever their marketing choice: new opening hours, the shop opening, a change in how ordering works. No offers in it.",
  promotional:
    "Offers and news about products. Only reaches customers who agreed to receive news and offers by e-mail, and carries an unsubscribe link.",
  newsletter:
    "A regular letter with news and tips. Only reaches customers who agreed to receive news and offers by e-mail, and carries an unsubscribe link.",
};

/** The categories a new template may have (the system ones are built in). */
export const NEW_TEMPLATE_CATEGORIES: readonly EmailCategoryKey[] = [
  "service",
  "promotional",
  "newsletter",
];

export const LOCALE_NAMES = { nl: "Dutch", fr: "French", de: "German", en: "English" } as const;

export const CAMPAIGN_STATUS_LABELS: Record<string, string> = {
  scheduled: "Scheduled",
  sending: "Sending",
  sent: "Sent",
  cancelled: "Cancelled",
};

export const CAMPAIGN_STATUS_BADGE: Record<string, BadgeVariant> = {
  scheduled: "amber",
  sending: "primary",
  sent: "success",
  cancelled: "neutral",
};

export const AUDIENCE_LABELS: Record<string, string> = {
  addresses: "Chosen customers",
  all_customers: "All customers",
  test: "Test to yourself",
};

export const SKIP_REASON_LABELS: Record<string, string> = {
  inactive: "account suspended or gone",
  no_consent: "no longer agrees to offers by e-mail",
  template_off: "the automatic mail was switched off",
  cancelled: "the send was cancelled",
  reserved_address: "a test address",
};

const ERRORS: Record<string, string> = {
  "messaging.template_invalid": "Some details need a correction: see the fields marked below.",
  "messaging.template_stale":
    "Someone saved this e-mail in the meantime. Reload the page to see their changes, then make yours again.",
  "messaging.template_not_found": "This e-mail no longer exists.",
  "messaging.template_archived": "This e-mail was archived; it can no longer be changed or sent.",
  "messaging.template_system": "The automatic e-mails can't be archived. Switch it off instead.",
  "messaging.template_in_use":
    "A send of this e-mail is scheduled or running. Cancel it first, then archive.",
  "messaging.template_not_sendable":
    "This e-mail can't be sent by hand: it is switched off, or it is an automatic e-mail.",
  "messaging.addresses_invalid":
    "Some addresses are not valid e-mail addresses. Put one address per line.",
  "messaging.no_recipients":
    "Nobody would get this e-mail: no active customer matches, or none of them agreed to receive offers.",
  "messaging.campaign_invalid": "Pick a moment within the next year.",
  "messaging.campaign_not_found": "This send no longer exists.",
  "messaging.campaign_finished": "This send is already finished.",
  "messaging.test_staff_only": "Only a staff member can send a test to themselves.",
  "kernel.forbidden": "Your role can't do this. Ask the owner.",
  "kernel.validation_failed": "Some details are not valid. Reload the page and try again.",
};

export function emailErrorMessage(code: string | undefined): string {
  return (code && ERRORS[code]) || "That did not work. Try again in a moment.";
}

const ISSUES: Record<string, string> = {
  required: "Fill this in.",
  too_long: "This is too long.",
  invalid_link: "Use a path on the shop (for example /nl/search) or a link starting with https://.",
  link_needed: "A button needs a link: fill in the button link, or clear the button text.",
  not_allowed: "This category can't be chosen here.",
};

export function emailFieldMessage(code: string | undefined): string | undefined {
  return code ? (ISSUES[code] ?? "This is not valid.") : undefined;
}
