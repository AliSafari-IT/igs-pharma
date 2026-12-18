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
    "Sent by the shop itself when something happens: a new account, a sign-in code, a password change, an order placed, paid, ready or shipped. Edit the words; you don't send them by hand.",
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

/** The two groups of automatic mails on the e-mail centre's page. */
export const SYSTEM_GROUP_LABELS = {
  account: "Account and sign-in",
  orders: "Orders",
} as const;

/** What each value in an automatic mail stands for, for the editor. */
export const VARIABLE_LABELS = {
  name: "the customer's name",
  code: "the 6-digit code (on a line of its own it is shown large)",
  link: "the link the mail is about (use it as the button link)",
  reference: "the order number, like IGS-2026-000123",
  amount: "the refunded amount, like € 12,50",
  tracking_link: "the carrier's tracking page (use it as the button link; no button without one)",
} as const;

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
  "messaging.image_invalid":
    "That file can't be a logo: use a PNG, JPG or GIF of at most 512 KB, 16 to 2000 pixels a side.",
  "messaging.image_in_use":
    "An e-mail still shows this image. Pick another logo there first, then remove it.",
  "messaging.image_not_found": "This image no longer exists.",
  "kernel.forbidden": "Your role can't do this. Ask the owner.",
  "kernel.validation_failed": "Some details are not valid. Reload the page and try again.",
};

/** Why an upload was refused, by the issue of its `file` field. */
export const IMAGE_ISSUES: Record<string, string> = {
  size: "The file is too big: a logo may be at most 512 KB. Save it smaller and try again.",
  type: "Only PNG, JPG and GIF pictures can be a logo (most mail programs don't show SVG or WebP).",
  dimensions: "The picture must be 16 to 2000 pixels on each side.",
};

/** The tones, as staff choose them: name and when to use it. */
export const TONE_CHOICES = [
  { value: "none", label: "No icon", hint: "Just the heading." },
  { value: "info", label: "Information", hint: "News, a code, a link, a change." },
  { value: "success", label: "Success", hint: "Done: paid, shipped, ready." },
  { value: "tip", label: "Tip", hint: "Advice, something handy to know." },
  { value: "offer", label: "Offer", hint: "A promotion or a discount." },
  { value: "warning", label: "Warning", hint: "Needs attention: a delay, a missing product." },
  { value: "danger", label: "Danger", hint: "Act now: a recall, a safety notice." },
  { value: "failure", label: "Failure", hint: "Something did not work: a payment, a delivery." },
] as const;

export function emailErrorMessage(code: string | undefined): string {
  return (code && ERRORS[code]) || "That did not work. Try again in a moment.";
}

const ISSUES: Record<string, string> = {
  required: "Fill this in.",
  too_long: "This is too long.",
  invalid_link: "Use a path on the shop (for example /nl/search) or a link starting with https://.",
  link_needed: "A button needs a link: fill in the button link, or clear the button text.",
  placeholder_missing:
    "This automatic e-mail can't go without one of its values: put back each value marked as required below.",
  secret_in_subject:
    "A code or a link can't be in the subject: a phone's lock screen shows subjects. Put it in the message.",
  not_allowed: "This category can't be chosen here.",
};

export function emailFieldMessage(code: string | undefined): string | undefined {
  return code ? (ISSUES[code] ?? "This is not valid.") : undefined;
}
