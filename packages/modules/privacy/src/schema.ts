import { newId } from "@igs/db/ids";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgSchema,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import {
  ART9_CONDITIONS,
  BREACH_EVENT_KINDS,
  BREACH_NATURES,
  BREACH_RISKS,
  BREACH_STATUSES,
  BREACH_SUBJECT_EXEMPTIONS,
  CONSENT_PURPOSES,
  CONSENT_SOURCES,
  DSR_CHANNELS,
  DSR_EVENT_KINDS,
  DSR_EXTENSION_REASONS,
  DSR_STATUSES,
  DSR_TYPES,
  LAWFUL_BASES,
  PERSONAL_DATA_CATEGORIES,
  RETENTION_KEYS,
} from "./domain";

/**
 * Privacy module tables (igs-pharma#58, domain-model §10). Owned by this module (D-001), Postgres
 * schema `privacy`; UUIDv7 ids generated app-side (D-003); timestamptz everywhere.
 *
 * `consent_events` and `dsr_events` are append-only ledgers (a trigger in migration
 * `privacy_append_only` refuses UPDATE, DELETE and TRUNCATE): the current consent for a subject and
 * purpose is its latest event, never a stored flag, and a request's timeline is never rewritten.
 * `subject_ref` is personal data (an e-mail address): it never goes into the audit trail or logs.
 */
export const privacy = pgSchema("privacy");

const oneOf = (column: string, values: readonly string[]) =>
  sql.raw(`${column} IN (${values.map((v) => `'${v}'`).join(", ")})`);

/** A `text[]` column holds only these values (and at least one when `nonEmpty`). */
const subsetOf = (column: string, values: readonly string[], nonEmpty = true) =>
  sql.raw(
    `${column} <@ ARRAY[${values.map((v) => `'${v}'`).join(", ")}]::text[]${nonEmpty ? ` AND cardinality(${column}) > 0` : ""}`,
  );

const id = () =>
  uuid("id")
    .primaryKey()
    .$defaultFn(() => newId());

export const consentEvents = privacy.table(
  "consent_events",
  {
    id: id(),
    subjectRef: text("subject_ref").notNull(),
    purpose: text("purpose").notNull(),
    granted: boolean("granted").notNull(),
    /** The privacy policy version the person saw when giving or withdrawing consent. */
    policyVersion: text("policy_version").notNull(),
    source: text("source").notNull(),
    actorType: text("actor_type").notNull(),
    actorId: text("actor_id").notNull(),
    at: timestamp("at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check("consent_events_purpose_check", oneOf("purpose", CONSENT_PURPOSES)),
    check("consent_events_source_check", oneOf("source", CONSENT_SOURCES)),
    index("consent_events_subject_purpose_at_idx").on(t.subjectRef, t.purpose, t.at),
  ],
);

export const dsrRequests = privacy.table(
  "dsr_requests",
  {
    id: id(),
    subjectRef: text("subject_ref").notNull(),
    type: text("type").notNull(),
    channel: text("channel").notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull(),
    /**
     * The CURRENT deadline: `received_at` + one calendar month (Brussels, `dsrDueAt`), or the
     * extended one once extended (`dsrExtendedDueAt`, igs-pharma#88 C9).
     */
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    status: text("status").notNull(),
    /** Free text written by staff; never copied into the audit trail. */
    note: text("note"),
    createdBy: text("created_by").notNull(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    closedReason: text("closed_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    // art. 12(3) extension (igs-pharma#88 C9): all four set, or none
    /** The one-month deadline the extension replaced. */
    originalDueAt: timestamp("original_due_at", { withTimezone: true }),
    extendedAt: timestamp("extended_at", { withTimezone: true }),
    extensionMonths: integer("extension_months"),
    /** A reason code (`DSR_EXTENSION_REASONS`), never free text. */
    extensionReason: text("extension_reason"),
    /** When staff told the person about the extension (the system sends nothing, D-019). */
    extensionNoticeAt: timestamp("extension_notice_at", { withTimezone: true }),
  },
  (t) => [
    check("dsr_requests_type_check", oneOf("type", DSR_TYPES)),
    check("dsr_requests_channel_check", oneOf("channel", DSR_CHANNELS)),
    check("dsr_requests_status_check", oneOf("status", DSR_STATUSES)),
    check("dsr_requests_due_check", sql`${t.dueAt} > ${t.receivedAt}`),
    check(
      "dsr_requests_extension_check",
      sql`(${t.originalDueAt} IS NULL AND ${t.extendedAt} IS NULL AND ${t.extensionMonths} IS NULL AND ${t.extensionReason} IS NULL AND ${t.extensionNoticeAt} IS NULL) OR (${t.originalDueAt} IS NOT NULL AND ${t.extendedAt} IS NOT NULL AND ${t.extensionMonths} IN (1, 2) AND ${t.extensionReason} IS NOT NULL AND ${t.dueAt} > ${t.originalDueAt})`,
    ),
    check(
      "dsr_requests_extension_reason_check",
      sql`${t.extensionReason} IS NULL OR ${oneOf("extension_reason", DSR_EXTENSION_REASONS)}`,
    ),
    index("dsr_requests_status_due_idx").on(t.status, t.dueAt),
    index("dsr_requests_subject_ref_idx").on(t.subjectRef),
  ],
);

export const dsrEvents = privacy.table(
  "dsr_events",
  {
    id: id(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => dsrRequests.id, { onDelete: "restrict" }),
    /** `null` for the event that logged the request. */
    fromStatus: text("from_status"),
    toStatus: text("to_status").notNull(),
    note: text("note"),
    actorType: text("actor_type").notNull(),
    actorId: text("actor_id").notNull(),
    at: timestamp("at", { withTimezone: true }).defaultNow().notNull(),
    /**
     * `status` (a status change), `extended` (the deadline was extended) or `notice_sent` (staff told
     * the person). For the last two the status stays: `from_status` = `to_status` (igs-pharma#88 C9).
     */
    kind: text("kind").notNull().default("status"),
  },
  (t) => [
    check("dsr_events_to_status_check", oneOf("to_status", DSR_STATUSES)),
    check("dsr_events_kind_check", oneOf("kind", DSR_EVENT_KINDS)),
    index("dsr_events_request_at_idx").on(t.requestId, t.at),
  ],
);

/**
 * How long personal data is kept (igs-pharma#88). Written by migrations only: the runtime roles can
 * read it and nothing else, so the worker that purges cannot shorten retention. `months` is `NULL`
 * for "keep": the purge function skips that scope. Every row awaits the privacy adviser's decision
 * (`awaits_adviser`). The purge itself is `privacy.purge_expired_data()` (a definer function).
 */
export const retentionPolicy = privacy.table(
  "retention_policy",
  {
    key: text("key").primaryKey(),
    months: integer("months"),
    awaitsAdviser: boolean("awaits_adviser").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check("retention_policy_key_check", oneOf("key", RETENTION_KEYS)),
    check("retention_policy_months_check", sql`${t.months} IS NULL OR ${t.months} >= 0`),
  ],
);

/**
 * The register of personal-data breaches (GDPR art. 33(5)): every breach is documented, whether or
 * not it had to be notified. Staff text (title, description, consequences, measures, reasons) must
 * not name the people concerned; it never goes into the audit trail. The 72-hour clock for telling
 * the Data Protection Authority (GBA/APD) starts at `aware_at` (art. 33(1)).
 */
export const breaches = privacy.table(
  "breaches",
  {
    id: id(),
    title: text("title").notNull(),
    /** When the pharmacy became aware of the breach: starts the 72-hour clock. */
    awareAt: timestamp("aware_at", { withTimezone: true }).notNull(),
    /** When it happened, if known. */
    occurredAt: timestamp("occurred_at", { withTimezone: true }),
    natures: text("natures").array().notNull(),
    dataCategories: text("data_categories").array().notNull(),
    description: text("description").notNull(),
    /** Approximate number of people concerned (art. 33(3)(a)); `null` while unknown. */
    subjectsApprox: integer("subjects_approx"),
    /** Approximate number of records concerned; `null` while unknown. */
    recordsApprox: integer("records_approx"),
    /** Likely consequences (art. 33(3)(c)). */
    consequences: text("consequences"),
    /** Measures taken or proposed (art. 33(3)(d)). */
    measures: text("measures"),
    risk: text("risk").notNull().default("unassessed"),
    /** Why the risk was assessed so: required once assessed (art. 33(5) documents the reasoning). */
    riskReason: text("risk_reason"),
    status: text("status").notNull().default("open"),
    /** When the authority was told (the system sends nothing: staff use the GBA/APD online form). */
    authorityNotifiedAt: timestamp("authority_notified_at", { withTimezone: true }),
    /** The authority's file reference, if one was given. */
    authorityReference: text("authority_reference"),
    /** Why the notice came after 72 hours (art. 33(1)): required when it did. */
    authorityLateReason: text("authority_late_reason"),
    subjectsNotifiedAt: timestamp("subjects_notified_at", { withTimezone: true }),
    /** Art. 34(3) exemption code instead of telling the people concerned one by one. */
    subjectsExemption: text("subjects_exemption"),
    createdBy: text("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
  },
  (t) => [
    check("breaches_natures_check", subsetOf("natures", BREACH_NATURES)),
    check("breaches_data_categories_check", subsetOf("data_categories", PERSONAL_DATA_CATEGORIES)),
    check("breaches_risk_check", oneOf("risk", BREACH_RISKS)),
    check("breaches_status_check", oneOf("status", BREACH_STATUSES)),
    check(
      "breaches_subjects_exemption_check",
      sql`${t.subjectsExemption} IS NULL OR ${oneOf("subjects_exemption", BREACH_SUBJECT_EXEMPTIONS)}`,
    ),
    check(
      "breaches_counts_check",
      sql`(${t.subjectsApprox} IS NULL OR ${t.subjectsApprox} >= 0) AND (${t.recordsApprox} IS NULL OR ${t.recordsApprox} >= 0)`,
    ),
    check("breaches_closed_check", sql`(${t.status} = 'closed') = (${t.closedAt} IS NOT NULL)`),
    index("breaches_status_aware_idx").on(t.status, t.awareAt),
  ],
);

/** A breach's timeline: append-only (the `privacy.reject_mutation()` trigger), like `dsr_events`. */
export const breachEvents = privacy.table(
  "breach_events",
  {
    id: id(),
    breachId: uuid("breach_id")
      .notNull()
      .references(() => breaches.id, { onDelete: "restrict" }),
    kind: text("kind").notNull(),
    /** For `status`: the status before and after. */
    fromStatus: text("from_status"),
    toStatus: text("to_status"),
    /** For `assessed`: the risk level set. */
    risk: text("risk"),
    note: text("note"),
    actorType: text("actor_type").notNull(),
    actorId: text("actor_id").notNull(),
    at: timestamp("at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check("breach_events_kind_check", oneOf("kind", BREACH_EVENT_KINDS)),
    index("breach_events_breach_at_idx").on(t.breachId, t.at),
  ],
);

/**
 * The register of processing activities (GDPR art. 30(1)): one row per purpose, kept by the
 * controller (the pharmacy) and shown to the authority on request (art. 30(4)). The controller's own
 * name and contact details come from the pharmacy details. Archived, never deleted: the register's
 * history is part of accountability (art. 5(2)).
 */
export const processingActivities = privacy.table(
  "processing_activities",
  {
    id: id(),
    name: text("name").notNull(),
    purpose: text("purpose").notNull(),
    lawfulBasis: text("lawful_basis").notNull(),
    /** The art. 9(2) condition when the activity touches health data; `null` otherwise. */
    art9Condition: text("art9_condition"),
    /** Categories of people (customers, staff, ...), free text. */
    dataSubjects: text("data_subjects").notNull(),
    dataCategories: text("data_categories").array().notNull(),
    /** Categories of recipients (art. 30(1)(d)). */
    recipients: text("recipients").notNull(),
    /** Transfers outside the EEA and their safeguards (art. 30(1)(e)); `null`: none. */
    transfers: text("transfers"),
    /** How long the data is kept (art. 30(1)(f)). */
    retention: text("retention").notNull(),
    /** Technical and organisational security measures (art. 30(1)(g)). */
    security: text("security").notNull(),
    position: integer("position").notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    updatedBy: text("updated_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check("processing_activities_lawful_basis_check", oneOf("lawful_basis", LAWFUL_BASES)),
    check(
      "processing_activities_art9_check",
      sql`${t.art9Condition} IS NULL OR ${oneOf("art9_condition", ART9_CONDITIONS)}`,
    ),
    check(
      "processing_activities_data_categories_check",
      subsetOf("data_categories", PERSONAL_DATA_CATEGORIES),
    ),
    index("processing_activities_position_idx").on(t.position),
  ],
);
