import type { LegalDocument, LegalLocale, LegalVersionStatus } from "@igs/config";
import type { BadgeVariant } from "@igs/ui";

/** The English text staff see on the "Legal texts" pages (D-006: the kernel carries no text). */

export const LEGAL_TITLE: Record<LegalDocument, string> = {
  terms: "Terms and conditions",
  privacy: "Privacy policy",
  cookies: "Cookie policy",
};

export const LEGAL_DESCRIPTION: Record<LegalDocument, string> = {
  terms: "Who sells, how ordering, payment, delivery, withdrawal and complaints work.",
  privacy: "Which personal data the shop processes, why, for how long, and the customer's rights.",
  cookies: "Which cookies the shop sets and why.",
};

export const LANGUAGE: Record<LegalLocale, string> = {
  nl: "Dutch",
  fr: "French",
  de: "German",
  en: "English",
};

export const STATUS_LABEL: Record<LegalVersionStatus, string> = {
  draft: "Draft",
  published: "Published",
  superseded: "Superseded",
};

export const STATUS_BADGE: Record<LegalVersionStatus, BadgeVariant> = {
  draft: "amber",
  published: "success",
  superseded: "neutral",
};

const ERRORS: Record<string, string> = {
  "pharmacy.legal_invalid": "Some languages need a correction: see the tabs marked below.",
  "pharmacy.legal_stale":
    "Someone saved this draft in the meantime. Reload the page to see their version, then make your change again.",
  "pharmacy.legal_draft_exists":
    "There is already an open draft for this text. Reload the page to continue it, or delete it first.",
  "pharmacy.legal_no_draft": "There is no open draft any more. Reload the page.",
  "identity.fresh_mfa_required": "Confirm it's you with your passkey first, then try again.",
  "kernel.forbidden": "Only the owner can change the legal texts.",
  "kernel.validation_failed": "Something in the form is not valid. Reload the page and try again.",
};

export function legalErrorMessage(code: string | undefined): string {
  return (code && ERRORS[code]) || "That did not work. Try again in a moment.";
}

const ISSUES: Record<string, string> = {
  required: "Write this language before you publish: the shop shows every language.",
  too_long: "This text is too long.",
  unknown_placeholder:
    "Uses a placeholder the shop does not know. Use only the ones listed under the editor.",
  unsafe_link:
    "Has a link the shop will not show. Links must start with /, https://, mailto: or tel:.",
};

export const legalIssueMessage = (code: string | undefined): string | undefined =>
  code ? (ISSUES[code] ?? ISSUES.unsafe_link) : undefined;
