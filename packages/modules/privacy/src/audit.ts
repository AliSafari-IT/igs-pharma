import { z } from "zod";

import {
  BREACH_RISKS,
  BREACH_STATUSES,
  BREACH_SUBJECT_EXEMPTIONS,
  CONSENT_PURPOSES,
  CONSENT_SOURCES,
  DSR_CHANNELS,
  DSR_EXTENSION_REASONS,
  DSR_STATUSES,
  DSR_TYPES,
  LAWFUL_BASES,
} from "./domain";

/** Audit actions recorded by the privacy commands (`<domain>.<noun>.<verb>`). */
export const PRIVACY_AUDIT = {
  consentRecorded: "privacy.consent.recorded",
  dsrCreated: "privacy.dsr.created",
  dsrTransitioned: "privacy.dsr.transitioned",
  retentionPurged: "privacy.retention.purged",
  dsrExtended: "privacy.dsr.extended",
  dsrExtensionNoticeRecorded: "privacy.dsr.extension_notice_recorded",
  breachCreated: "privacy.breach.created",
  breachUpdated: "privacy.breach.updated",
  breachAssessed: "privacy.breach.assessed",
  breachAuthorityNotified: "privacy.breach.authority_notified",
  breachSubjectsNotified: "privacy.breach.subjects_notified",
  breachTransitioned: "privacy.breach.transitioned",
  activityCreated: "privacy.register.activity_created",
  activityUpdated: "privacy.register.activity_updated",
  activityArchived: "privacy.register.activity_archived",
} as const;

const consentRecorded = z.object({
  consentEventId: z.uuid(),
  purpose: z.enum(CONSENT_PURPOSES),
  granted: z.boolean(),
  source: z.enum(CONSENT_SOURCES),
});
const dsrCreated = z.object({
  requestId: z.uuid(),
  type: z.enum(DSR_TYPES),
  channel: z.enum(DSR_CHANNELS),
});
const dsrTransitioned = z.object({
  requestId: z.uuid(),
  from: z.enum(DSR_STATUSES),
  to: z.enum(DSR_STATUSES),
});
const dsrExtended = z.object({
  requestId: z.uuid(),
  months: z.union([z.literal(1), z.literal(2)]),
  reason: z.enum(DSR_EXTENSION_REASONS),
});
const dsrExtensionNoticeRecorded = z.object({ requestId: z.uuid() });

const retentionPurged = z.object({
  consentEvents: z.number().int().min(0),
  dsrRequests: z.number().int().min(0),
  dsrEvents: z.number().int().min(0),
});

// breaches and the register: ids and codes only, never the staff text (it may describe people)
const breachId = z.object({ breachId: z.uuid() });
/** `healthData`: whether health data is concerned (the one category that changes the urgency). */
const breachCreated = z.object({ breachId: z.uuid(), healthData: z.boolean() });
const breachAssessed = z.object({
  breachId: z.uuid(),
  from: z.enum(BREACH_RISKS),
  to: z.enum(BREACH_RISKS),
});
const breachAuthorityNotified = z.object({ breachId: z.uuid(), late: z.boolean() });
const breachSubjectsNotified = z.object({
  breachId: z.uuid(),
  exemption: z.enum(BREACH_SUBJECT_EXEMPTIONS).nullable(),
});
const breachTransitioned = z.object({
  breachId: z.uuid(),
  from: z.enum(BREACH_STATUSES),
  to: z.enum(BREACH_STATUSES),
});
const activityChanged = z.object({ activityId: z.uuid(), lawfulBasis: z.enum(LAWFUL_BASES) });
const activityArchived = z.object({ activityId: z.uuid() });

/** The signature of `registerAuditAction` from `@igs/module-audit`. */
export type RegisterAuditAction = (action: string, data: z.ZodObject<z.ZodRawShape>) => void;

/**
 * Registers the privacy audit actions: identifiers and statuses only (D-028). The subject's e-mail
 * address and the staff notes never enter the audit trail; the entry points at the request or the
 * consent event, which holds them. Each composition root that runs privacy commands calls it once,
 * before `configureKernel`, passing `registerAuditAction` from `@igs/module-audit`.
 */
export function registerAuditActions(register: RegisterAuditAction): void {
  register(PRIVACY_AUDIT.consentRecorded, consentRecorded);
  register(PRIVACY_AUDIT.dsrCreated, dsrCreated);
  register(PRIVACY_AUDIT.dsrTransitioned, dsrTransitioned);
  register(PRIVACY_AUDIT.retentionPurged, retentionPurged);
  register(PRIVACY_AUDIT.dsrExtended, dsrExtended);
  register(PRIVACY_AUDIT.dsrExtensionNoticeRecorded, dsrExtensionNoticeRecorded);
  register(PRIVACY_AUDIT.breachCreated, breachCreated);
  register(PRIVACY_AUDIT.breachUpdated, breachId);
  register(PRIVACY_AUDIT.breachAssessed, breachAssessed);
  register(PRIVACY_AUDIT.breachAuthorityNotified, breachAuthorityNotified);
  register(PRIVACY_AUDIT.breachSubjectsNotified, breachSubjectsNotified);
  register(PRIVACY_AUDIT.breachTransitioned, breachTransitioned);
  register(PRIVACY_AUDIT.activityCreated, activityChanged);
  register(PRIVACY_AUDIT.activityUpdated, activityChanged);
  register(PRIVACY_AUDIT.activityArchived, activityArchived);
}
