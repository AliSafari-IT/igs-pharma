/**
 * Privacy domain rules (igs-pharma#58, domain-model §10, gdpr-and-privacy §5–6), free of I/O:
 * drizzle-kit loads this file through `schema.ts`, so it imports only pure leaf packages (`@igs/time`).
 */
import { addBrusselsMonths } from "@igs/time";

/** What a consent is for. The storefront banner (Phase 1b) records the same purposes. */
export const CONSENT_PURPOSES = ["marketing_email", "analytics_cookies"] as const;
export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];

/** Where a consent was given or withdrawn. */
export const CONSENT_SOURCES = [
  "storefront",
  "in_store",
  "phone",
  "back_office",
  "import",
] as const;
export type ConsentSource = (typeof CONSENT_SOURCES)[number];

/** The sources staff pick in the back-office form (`storefront` and `import` come from systems). */
export const STAFF_CONSENT_SOURCES = ["in_store", "phone", "back_office"] as const;
export type StaffConsentSource = (typeof STAFF_CONSENT_SOURCES)[number];

/** GDPR art. 15–21. `access` also covers a request for the data in a portable file (art. 20). */
export const DSR_TYPES = [
  "access",
  "erasure",
  "rectification",
  "restriction",
  "objection",
] as const;
export type DsrType = (typeof DSR_TYPES)[number];

/** How the request reached us. `account` is a customer's own request from their storefront account (D-044). */
export const DSR_CHANNELS = ["email", "in_store", "post", "other", "account"] as const;
export type DsrChannel = (typeof DSR_CHANNELS)[number];

export const DSR_STATUSES = ["received", "in_progress", "completed", "rejected"] as const;
export type DsrStatus = (typeof DSR_STATUSES)[number];

/** Statuses a request can no longer leave. */
export const FINAL_DSR_STATUSES: readonly DsrStatus[] = ["completed", "rejected"];

/** The allowed moves: `received → in_progress → completed`, and `received | in_progress → rejected`. */
const NEXT_STATUSES: Readonly<Record<DsrStatus, readonly DsrStatus[]>> = {
  received: ["in_progress", "rejected"],
  in_progress: ["completed", "rejected"],
  completed: [],
  rejected: [],
};

export const nextDsrStatuses = (from: DsrStatus): readonly DsrStatus[] => NEXT_STATUSES[from];

export const canMoveDsr = (from: DsrStatus, to: DsrStatus): boolean =>
  NEXT_STATUSES[from].includes(to);

export const isFinalDsrStatus = (status: DsrStatus): boolean => FINAL_DSR_STATUSES.includes(status);

const DAY_MS = 86_400_000;

/**
 * When the answer to a request received at `receivedAt` is due: GDPR art. 12(3) gives one month,
 * counted per Reg. (EEC, Euratom) 1182/71, i.e. the same date in the next month, or the last day of
 * that month when it has no such date. We add one calendar month on the Europe/Brussels calendar
 * (D-003), keep the local time of day and clamp to the month's last day. We do NOT extend a
 * deadline that falls on a weekend or holiday: an earlier internal deadline is safe, and
 * `isDsrOverdue` flagging a day early is acceptable. The extension is `dsrExtendedDueAt`.
 */
export function dsrDueAt(receivedAt: Date): Date {
  return addBrusselsMonths(receivedAt, 1);
}

/**
 * Art. 12(3) GDPR (igs-pharma#88 C9): the one-month deadline may be extended by up to two further
 * months for complex or numerous requests, with notice and reasons to the person within the first
 * month. Reason codes only (no free text: it could hold personal data).
 */
export const DSR_EXTENSION_REASONS = ["complex", "numerous"] as const;
export type DsrExtensionReason = (typeof DSR_EXTENSION_REASONS)[number];

/** By how many calendar months a deadline may be extended. */
export const DSR_EXTENSION_MONTHS = [1, 2] as const;
export type DsrExtensionMonths = (typeof DSR_EXTENSION_MONTHS)[number];

/** What a timeline entry records: a status change, the extension, or the notice sent about it. */
export const DSR_EVENT_KINDS = ["status", "extended", "notice_sent"] as const;
export type DsrEventKind = (typeof DSR_EVENT_KINDS)[number];

/** The extended deadline: the original one plus `months` calendar months (Europe/Brussels). */
export function dsrExtendedDueAt(originalDueAt: Date, months: DsrExtensionMonths): Date {
  return addBrusselsMonths(originalDueAt, months);
}

/**
 * Whether an open request may still be extended at `now`: once, and only before its original
 * deadline (the notice must reach the person within the first month).
 */
export const canExtendDsr = (
  status: DsrStatus,
  extended: boolean,
  originalDueAt: Date,
  now: Date,
): boolean => !isFinalDsrStatus(status) && !extended && now.getTime() < originalDueAt.getTime();

/** An open request whose deadline has passed. */
export const isDsrOverdue = (status: DsrStatus, dueAt: Date, now: Date): boolean =>
  !isFinalDsrStatus(status) && dueAt.getTime() < now.getTime();

/** Whole days until `dueAt`, rounded up (0 on the day it falls due, negative once overdue). */
export const daysUntil = (dueAt: Date, now: Date): number =>
  Math.ceil((dueAt.getTime() - now.getTime()) / DAY_MS);

export const MAX_SUBJECT_REF_LENGTH = 254;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * The subject reference of v1: the person's e-mail address, trimmed and lower-cased so the same
 * person always gets the same reference. `null` when it is not a plausible e-mail address. Once
 * customer accounts exist, requests and consents also get the customer id.
 */
export function normalizeSubjectRef(value: string): string | null {
  const ref = value.trim().toLowerCase();
  if (ref.length === 0 || ref.length > MAX_SUBJECT_REF_LENGTH || !EMAIL.test(ref)) return null;
  return ref;
}

/**
 * Retention of personal data in the privacy ledgers (igs-pharma#88, REQ-PRV-04). The periods are legal
 * decisions: this is the documented default per key, seeded into `privacy.retention_policy` by a
 * migration (a test keeps the two equal); the purge function reads the TABLE, so a value changes by a
 * reviewed migration, never by the worker. `months: null` means keep: never purge that scope.
 *
 * **Every value here awaits the privacy adviser (and the owner) to confirm.**
 */
export const RETENTION_KEYS = ["consent_after_withdrawal", "dsr_after_close"] as const;
export type RetentionKey = (typeof RETENTION_KEYS)[number];

export interface RetentionDefault {
  /** Calendar months (Europe/Brussels) after the clock starts; `null`: keep, never purge. */
  readonly months: number | null;
  /** Always `true` until the adviser has decided; flipped by the migration that sets the real value. */
  readonly awaitsPrivacyAdviser: boolean;
  readonly description: string;
}

export const RETENTION_DEFAULTS: Readonly<Record<RetentionKey, RetentionDefault>> = {
  consent_after_withdrawal: {
    months: 60,
    awaitsPrivacyAdviser: true,
    description:
      "A consent chain whose latest event is a withdrawal is deleted this many months after it (consent period + 5 years, REQ-PRV-04). A chain whose latest event is a grant is never purged.",
  },
  dsr_after_close: {
    months: null,
    awaitsPrivacyAdviser: true,
    description:
      "A closed data-subject request is deleted with its events this many months after it closed. Switched OFF (keep): the requests are also the evidence that deadlines were met.",
  },
};

// ---------------------------------------------------------------------------------------------
// Personal-data breaches (GDPR art. 33–34; Belgian authority: GBA/APD)
// ---------------------------------------------------------------------------------------------

/**
 * What kind of breach (EDPB Guidelines 9/2022): data seen by someone who should not
 * (`confidentiality`), changed (`integrity`), or lost or unreachable (`availability`). One or more.
 */
export const BREACH_NATURES = ["confidentiality", "integrity", "availability"] as const;
export type BreachNature = (typeof BREACH_NATURES)[number];

/**
 * Categories of personal data, shared by the breach register and the register of processing
 * activities (art. 30(1)(c), art. 33(3)(a)). `health` covers anything that reveals health, such as
 * the medicines in an order (gdpr-and-privacy §1).
 */
export const PERSONAL_DATA_CATEGORIES = [
  "identity",
  "contact",
  "account",
  "orders",
  "health",
  "payment",
  "technical",
  "communications",
  "staff",
] as const;
export type PersonalDataCategory = (typeof PERSONAL_DATA_CATEGORIES)[number];

/**
 * The risk to the people concerned, which decides who must be told (art. 33(1), 34(1)):
 * `unlikely`: document only; `risk`: tell the Data Protection Authority within 72 hours;
 * `high_risk`: also tell the people concerned without undue delay. `unassessed` until staff decide.
 */
export const BREACH_RISKS = ["unassessed", "unlikely", "risk", "high_risk"] as const;
export type BreachRisk = (typeof BREACH_RISKS)[number];

/** `open` (being handled) → `contained` (stopped, follow-up running) → `closed`. */
export const BREACH_STATUSES = ["open", "contained", "closed"] as const;
export type BreachStatus = (typeof BREACH_STATUSES)[number];

const NEXT_BREACH_STATUSES: Readonly<Record<BreachStatus, readonly BreachStatus[]>> = {
  open: ["contained", "closed"],
  contained: ["closed"],
  closed: [],
};

export const nextBreachStatuses = (from: BreachStatus): readonly BreachStatus[] =>
  NEXT_BREACH_STATUSES[from];

export const canMoveBreach = (from: BreachStatus, to: BreachStatus): boolean =>
  NEXT_BREACH_STATUSES[from].includes(to);

/**
 * Why the people concerned are NOT told of a high-risk breach (art. 34(3)): the data was
 * unintelligible to others (`unintelligible`, e.g. encrypted), later measures removed the high risk
 * (`risk_removed`), or telling each person would take disproportionate effort and a public
 * communication was made instead (`public_communication`).
 */
export const BREACH_SUBJECT_EXEMPTIONS = [
  "unintelligible",
  "risk_removed",
  "public_communication",
] as const;
export type BreachSubjectExemption = (typeof BREACH_SUBJECT_EXEMPTIONS)[number];

/** What a breach timeline entry records. */
export const BREACH_EVENT_KINDS = [
  "created",
  "updated",
  "assessed",
  "authority_notified",
  "subjects_notified",
  "status",
] as const;
export type BreachEventKind = (typeof BREACH_EVENT_KINDS)[number];

/** Art. 33(1): the authority is told within 72 hours of becoming aware of the breach. */
export const BREACH_AUTHORITY_HOURS = 72;

const HOUR_MS = 3_600_000;

/** When the authority must have been told: 72 hours (real hours, not calendar days) after awareness. */
export const breachAuthorityDueAt = (awareAt: Date): Date =>
  new Date(awareAt.getTime() + BREACH_AUTHORITY_HOURS * HOUR_MS);

/** Whether this risk level means the authority must be told (art. 33(1)). */
export const breachNeedsAuthorityNotice = (risk: BreachRisk): boolean =>
  risk === "risk" || risk === "high_risk";

/** Whether this risk level means the people concerned must be told (art. 34(1)). */
export const breachNeedsSubjectNotice = (risk: BreachRisk): boolean => risk === "high_risk";

/**
 * Whether the authority notice is late at `now`: not sent yet, past 72 hours, and not ruled out by
 * an `unlikely` assessment. An unassessed breach counts: the clock runs while staff decide.
 */
export const isBreachAuthorityNoticeOverdue = (
  breach: {
    readonly risk: BreachRisk;
    readonly awareAt: Date;
    readonly authorityNotifiedAt: Date | null;
  },
  now: Date,
): boolean =>
  breach.risk !== "unlikely" &&
  breach.authorityNotifiedAt === null &&
  breachAuthorityDueAt(breach.awareAt).getTime() < now.getTime();

/** Whole hours until the 72-hour deadline, rounded down (negative once past). */
export const hoursUntil = (dueAt: Date, now: Date): number =>
  Math.floor((dueAt.getTime() - now.getTime()) / HOUR_MS);

/**
 * What still blocks closing a breach, as error codes (empty: it may close): the risk must be
 * assessed, a notifiable breach notified to the authority, and a high-risk one to the people
 * concerned (or an art. 34(3) exemption recorded).
 */
export function breachCloseBlockers(breach: {
  readonly risk: BreachRisk;
  readonly authorityNotifiedAt: Date | null;
  readonly subjectsNotifiedAt: Date | null;
  readonly subjectsExemption: string | null;
}): string[] {
  const blockers: string[] = [];
  if (breach.risk === "unassessed") blockers.push("privacy.breach_unassessed");
  if (breachNeedsAuthorityNotice(breach.risk) && !breach.authorityNotifiedAt) {
    blockers.push("privacy.breach_authority_notice_missing");
  }
  if (
    breachNeedsSubjectNotice(breach.risk) &&
    !breach.subjectsNotifiedAt &&
    !breach.subjectsExemption
  ) {
    blockers.push("privacy.breach_subject_notice_missing");
  }
  return blockers;
}

// ---------------------------------------------------------------------------------------------
// Register of processing activities (GDPR art. 30(1))
// ---------------------------------------------------------------------------------------------

/** Art. 6(1)(a)–(f). */
export const LAWFUL_BASES = [
  "consent",
  "contract",
  "legal_obligation",
  "vital_interests",
  "public_task",
  "legitimate_interest",
] as const;
export type LawfulBasis = (typeof LAWFUL_BASES)[number];

/** Art. 9(2) conditions this pharmacy may rely on, for an activity that touches health data. */
export const ART9_CONDITIONS = [
  "explicit_consent",
  "vital_interests",
  "legal_claims",
  "health_care",
  "public_health",
] as const;
export type Art9Condition = (typeof ART9_CONDITIONS)[number];
