import type {
  Art9Condition,
  BreachEventKind,
  BreachNature,
  BreachRisk,
  BreachStatus,
  BreachSubjectExemption,
  LawfulBasis,
  PersonalDataCategory,
} from "@igs/module-privacy";
import { brusselsInstant, brusselsLocal } from "@igs/time";

/**
 * The English text staff see on the breach register (GDPR art. 33–34) and the register of processing
 * activities (art. 30). Type-only imports from the module: client components use these lists.
 */

export const BREACH_NATURE_LABELS: Record<BreachNature, string> = {
  confidentiality: "Confidentiality: data seen or taken by someone who should not have it",
  integrity: "Integrity: data changed without permission",
  availability: "Availability: data lost or unreachable",
};
export const BREACH_NATURE_OPTIONS = [
  "confidentiality",
  "integrity",
  "availability",
] as const satisfies readonly BreachNature[];

export const DATA_CATEGORY_LABELS: Record<PersonalDataCategory, string> = {
  identity: "Identity (name, date of birth)",
  contact: "Contact details (e-mail, phone, address)",
  account: "Account and sign-in data",
  orders: "Orders and purchases",
  health: "Health data (medicines, questionnaires)",
  payment: "Payment data",
  technical: "Technical data (IP address, logs)",
  communications: "Messages and correspondence",
  staff: "Staff data",
};
export const DATA_CATEGORY_OPTIONS = [
  "identity",
  "contact",
  "account",
  "orders",
  "health",
  "payment",
  "technical",
  "communications",
  "staff",
] as const satisfies readonly PersonalDataCategory[];

export const BREACH_RISK_LABELS: Record<BreachRisk, string> = {
  unassessed: "Not assessed yet",
  unlikely: "Unlikely to result in a risk: record only",
  risk: "Risk: tell the Data Protection Authority",
  high_risk: "High risk: tell the authority and the people concerned",
};
export const BREACH_RISK_SHORT: Record<BreachRisk, string> = {
  unassessed: "Not assessed",
  unlikely: "Unlikely",
  risk: "Risk",
  high_risk: "High risk",
};
/** The levels staff can choose (never back to "not assessed"). */
export const BREACH_RISK_OPTIONS = [
  "unlikely",
  "risk",
  "high_risk",
] as const satisfies readonly BreachRisk[];
export const BREACH_RISK_BADGE: Record<BreachRisk, "neutral" | "primary" | "amber" | "error"> = {
  unassessed: "neutral",
  unlikely: "primary",
  risk: "amber",
  high_risk: "error",
};

export const BREACH_STATUS_LABELS: Record<BreachStatus, string> = {
  open: "Open",
  contained: "Contained",
  closed: "Closed",
};
export const BREACH_STATUS_OPTIONS = [
  "open",
  "contained",
  "closed",
] as const satisfies readonly BreachStatus[];
export const BREACH_STATUS_BADGE: Record<BreachStatus, "neutral" | "primary" | "success"> = {
  open: "neutral",
  contained: "primary",
  closed: "success",
};

export const BREACH_EXEMPTION_LABELS: Record<BreachSubjectExemption, string> = {
  unintelligible: "The data was unintelligible to others (for example encrypted)",
  risk_removed: "Measures taken since mean the high risk is no longer likely",
  public_communication: "Telling each person is disproportionate: a public notice was made",
};
export const BREACH_EXEMPTION_OPTIONS = [
  "unintelligible",
  "risk_removed",
  "public_communication",
] as const satisfies readonly BreachSubjectExemption[];

export const BREACH_EVENT_LABELS: Record<BreachEventKind, string> = {
  created: "Breach logged",
  updated: "Facts updated",
  assessed: "Risk assessed",
  authority_notified: "Data Protection Authority told",
  subjects_notified: "People concerned: decision recorded",
  status: "Status changed",
};

export const LAWFUL_BASIS_LABELS: Record<LawfulBasis, string> = {
  consent: "Consent (art. 6(1)(a))",
  contract: "Contract (art. 6(1)(b))",
  legal_obligation: "Legal obligation (art. 6(1)(c))",
  vital_interests: "Vital interests (art. 6(1)(d))",
  public_task: "Public task (art. 6(1)(e))",
  legitimate_interest: "Legitimate interest (art. 6(1)(f))",
};
export const LAWFUL_BASIS_OPTIONS = [
  "contract",
  "legal_obligation",
  "consent",
  "legitimate_interest",
  "vital_interests",
  "public_task",
] as const satisfies readonly LawfulBasis[];

export const ART9_LABELS: Record<Art9Condition, string> = {
  explicit_consent: "Explicit consent (art. 9(2)(a))",
  vital_interests: "Vital interests (art. 9(2)(c))",
  legal_claims: "Legal claims (art. 9(2)(f))",
  health_care: "Health care by a professional bound by secrecy (art. 9(2)(h))",
  public_health: "Public health, e.g. medicine safety (art. 9(2)(i))",
};
export const ART9_OPTIONS = [
  "health_care",
  "public_health",
  "explicit_consent",
  "vital_interests",
  "legal_claims",
] as const satisfies readonly Art9Condition[];

/**
 * The Belgian supervisory authority. Breaches are notified through the portal on its website (eGov
 * sign-in for a company with a Belgian number), in Dutch, French or German: the first part within
 * 72 hours, the second within 21 days of the first.
 */
export const GBA_NAME = "Data Protection Authority (GBA/APD)";
export const GBA_URL = "https://www.dataprotectionauthority.be";

const ERRORS: Record<string, string> = {
  "privacy.breach_not_found": "This breach doesn't exist.",
  "privacy.breach_closed": "The breach is closed: it can no longer be changed.",
  "privacy.breach_aware_at_invalid": "The moment you became aware can't be in the future.",
  "privacy.breach_occurred_at_invalid":
    "When it happened can't be after the moment you became aware of it.",
  "privacy.breach_aware_at_locked":
    "The authority was already told: the moment you became aware can no longer change.",
  "privacy.breach_notice_date_invalid":
    "The date must be between the moment you became aware and now.",
  "privacy.breach_late_reason_required":
    "More than 72 hours have passed: say why the notice is late (GDPR art. 33(1)).",
  "privacy.breach_authority_already_notified": "The authority notice was already recorded.",
  "privacy.breach_subject_notice_invalid":
    "Give either the date the people were told, or the reason they were not.",
  "privacy.breach_subjects_already_recorded": "This was already recorded.",
  "privacy.breach_invalid_transition": "The breach can't move to that status from where it is now.",
  "privacy.breach_close_blocked":
    "The breach can't close yet: assess the risk and record every notice it needs first.",
  "privacy.breach_unassessed": "Assess the risk.",
  "privacy.breach_authority_notice_missing": "Record when the Data Protection Authority was told.",
  "privacy.breach_subject_notice_missing":
    "Record when the people concerned were told, or why they were not.",
  "privacy.activity_not_found": "This processing activity doesn't exist.",
  "privacy.activity_archived": "This activity is archived: it can no longer be changed.",
  "kernel.forbidden": "You don't have permission to do this.",
  "kernel.mfa_required": "Confirm your 2-step login first.",
  "kernel.validation_failed": "Some fields are missing or not filled in correctly.",
};

export const breachErrorMessage = (code: string | undefined): string =>
  (code && Object.hasOwn(ERRORS, code) && ERRORS[code]) || "That didn't work. Try again.";

/** "61 hours left", "Due within the hour", or "5 hours late". */
export function hoursLabel(hoursLeft: number): string {
  if (hoursLeft >= 1) return `${hoursLeft} hour${hoursLeft === 1 ? "" : "s"} left`;
  if (hoursLeft === 0) return "Due within the hour";
  const late = -hoursLeft;
  return `${late} hour${late === 1 ? "" : "s"} late`;
}

const LOCAL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/**
 * A `datetime-local` value read as Brussels wall time (`2026-12-18T09:30`), as an ISO instant; ""
 * for an empty or malformed value (the command then refuses or ignores it).
 */
export function brusselsInputToIso(value: string): string {
  const match = LOCAL.exec(value.trim());
  if (!match) return "";
  const [, year, month, day, hour, minute] = match.map(Number) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return "";
  return new Date(brusselsInstant({ year, month, day, hour, minute, second: 0 })).toISOString();
}

/** An instant as a `datetime-local` value on the Brussels clock (the form's default). */
export function isoToBrusselsInput(value: Date): string {
  const t = brusselsLocal(value.getTime());
  const two = (n: number) => String(n).padStart(2, "0");
  return `${t.year}-${two(t.month)}-${two(t.day)}T${two(t.hour)}:${two(t.minute)}`;
}
