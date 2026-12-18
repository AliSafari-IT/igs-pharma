import { newId } from "@igs/db/ids";
import { type Ctx, command, conflict, notFound, query, validationFailed } from "@igs/kernel";
import { PERMISSIONS } from "@igs/rbac";
import { asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";

import { PRIVACY_AUDIT } from "./audit";
import {
  BREACH_NATURES,
  BREACH_RISKS,
  BREACH_STATUSES,
  BREACH_SUBJECT_EXEMPTIONS,
  type BreachEventKind,
  type BreachNature,
  type BreachRisk,
  type BreachStatus,
  type BreachSubjectExemption,
  PERSONAL_DATA_CATEGORIES,
  type PersonalDataCategory,
  breachAuthorityDueAt,
  breachCloseBlockers,
  breachNeedsAuthorityNotice,
  breachNeedsSubjectNotice,
  canMoveBreach,
  hoursUntil,
  isBreachAuthorityNoticeOverdue,
  nextBreachStatuses,
} from "./domain";
import { breachEvents, breaches } from "./schema";

/**
 * The register of personal-data breaches (GDPR art. 33–34). Every breach is documented (art. 33(5)),
 * whether or not it had to be notified. The system tells nobody itself (D-019): staff notify the Data
 * Protection Authority (GBA/APD) through its online form and record here when, and the register keeps
 * the 72-hour clock. Staff free text never enters the audit trail, which holds ids and codes only.
 */

const shortText = z.string().trim().min(1).max(200);
const longText = z.string().trim().max(4000);
const optionalLong = longText.optional().transform((value) => (value ? value : null));
const approx = z
  .union([z.literal(""), z.coerce.number().int().min(0).max(100_000_000)])
  .optional()
  .transform((value) => (value === "" || value === undefined ? null : value));
const optionalDate = z
  .union([z.literal(""), z.coerce.date()])
  .optional()
  .transform((value) => (value === "" || value === undefined ? null : value));

const facts = {
  title: shortText,
  awareAt: z.coerce.date(),
  occurredAt: optionalDate,
  natures: z.array(z.enum(BREACH_NATURES)).min(1),
  dataCategories: z.array(z.enum(PERSONAL_DATA_CATEGORIES)).min(1),
  description: longText.min(1),
  subjectsApprox: approx,
  recordsApprox: approx,
  consequences: optionalLong,
  measures: optionalLong,
};

const unique = <T>(values: readonly T[]): T[] => [...new Set(values)];

function checkDates(ctx: Ctx, awareAt: Date, occurredAt: Date | null): void {
  if (Number.isNaN(awareAt.getTime()) || awareAt.getTime() > ctx.now.getTime()) {
    throw validationFailed("privacy.breach_aware_at_invalid", [
      { path: "awareAt", code: "privacy.breach_aware_at_invalid" },
    ]);
  }
  if (occurredAt && occurredAt.getTime() > awareAt.getTime()) {
    throw validationFailed("privacy.breach_occurred_at_invalid", [
      { path: "occurredAt", code: "privacy.breach_occurred_at_invalid" },
    ]);
  }
}

async function addEvent(
  ctx: Ctx,
  breachId: string,
  kind: BreachEventKind,
  extra: { fromStatus?: string; toStatus?: string; risk?: string; note?: string | null } = {},
): Promise<void> {
  await ctx.tx.insert(breachEvents).values({
    id: newId(),
    breachId,
    kind,
    fromStatus: extra.fromStatus ?? null,
    toStatus: extra.toStatus ?? null,
    risk: extra.risk ?? null,
    note: extra.note ?? null,
    actorType: ctx.actor.type,
    actorId: ctx.actor.id,
    at: ctx.now,
  });
}

/** The breach row, locked for the rest of the transaction (`privacy.breach_not_found`). */
async function lockedBreach(ctx: Ctx, breachId: string) {
  const [row] = await ctx.tx.select().from(breaches).where(eq(breaches.id, breachId)).for("update");
  if (!row) throw notFound("privacy.breach_not_found");
  return { ...row, status: row.status as BreachStatus, risk: row.risk as BreachRisk };
}

function requireOpen(status: BreachStatus): void {
  if (status === "closed") throw conflict("privacy.breach_closed");
}

/** Logs a breach the pharmacy has just become aware of. `awareAt` starts the 72-hour clock. */
export const createBreach = command({
  name: "privacy.breach.create",
  input: z.object(facts),
  output: z.object({ breachId: z.uuid() }),
  permission: PERMISSIONS.privacy.breachManage,
  async handler({ input, ctx }) {
    checkDates(ctx, input.awareAt, input.occurredAt);
    const breachId = newId();
    await ctx.tx.insert(breaches).values({
      id: breachId,
      title: input.title,
      awareAt: input.awareAt,
      occurredAt: input.occurredAt,
      natures: unique(input.natures),
      dataCategories: unique(input.dataCategories),
      description: input.description,
      subjectsApprox: input.subjectsApprox,
      recordsApprox: input.recordsApprox,
      consequences: input.consequences,
      measures: input.measures,
      risk: "unassessed",
      status: "open",
      createdBy: ctx.actor.id,
      createdAt: ctx.now,
      updatedAt: ctx.now,
    });
    await addEvent(ctx, breachId, "created", { toStatus: "open" });
    await ctx.audit.record({
      action: PRIVACY_AUDIT.breachCreated,
      entityType: "breach",
      entityId: breachId,
      data: { breachId, healthData: input.dataCategories.includes("health") },
    });
    return { breachId };
  },
});

/** Corrects or completes the facts of a breach that is not closed (what is known grows over days). */
export const updateBreach = command({
  name: "privacy.breach.update",
  input: z.object({ breachId: z.uuid(), ...facts }),
  permission: PERMISSIONS.privacy.breachManage,
  async handler({ input, ctx }) {
    const breach = await lockedBreach(ctx, input.breachId);
    requireOpen(breach.status);
    checkDates(ctx, input.awareAt, input.occurredAt);
    if (breach.authorityNotifiedAt && input.awareAt.getTime() !== breach.awareAt.getTime()) {
      // the notice was judged against this moment: changing it afterwards would rewrite history
      throw conflict("privacy.breach_aware_at_locked");
    }
    await ctx.tx
      .update(breaches)
      .set({
        title: input.title,
        awareAt: input.awareAt,
        occurredAt: input.occurredAt,
        natures: unique(input.natures),
        dataCategories: unique(input.dataCategories),
        description: input.description,
        subjectsApprox: input.subjectsApprox,
        recordsApprox: input.recordsApprox,
        consequences: input.consequences,
        measures: input.measures,
        updatedAt: ctx.now,
      })
      .where(eq(breaches.id, breach.id));
    await addEvent(ctx, breach.id, "updated");
    await ctx.audit.record({
      action: PRIVACY_AUDIT.breachUpdated,
      entityType: "breach",
      entityId: breach.id,
      data: { breachId: breach.id },
    });
  },
});

/**
 * Sets the risk to the people concerned, with the reasoning (art. 33(5) documents it). Can be
 * revised while the breach is not closed; never back to `unassessed`.
 */
export const assessBreach = command({
  name: "privacy.breach.assess",
  input: z.object({
    breachId: z.uuid(),
    risk: z.enum(BREACH_RISKS).exclude(["unassessed"]),
    reason: longText.min(1),
  }),
  permission: PERMISSIONS.privacy.breachManage,
  async handler({ input, ctx }) {
    const breach = await lockedBreach(ctx, input.breachId);
    requireOpen(breach.status);
    await ctx.tx
      .update(breaches)
      .set({ risk: input.risk, riskReason: input.reason, updatedAt: ctx.now })
      .where(eq(breaches.id, breach.id));
    await addEvent(ctx, breach.id, "assessed", { risk: input.risk, note: input.reason });
    await ctx.audit.record({
      action: PRIVACY_AUDIT.breachAssessed,
      entityType: "breach",
      entityId: breach.id,
      data: { breachId: breach.id, from: breach.risk, to: input.risk },
    });
  },
});

/**
 * Records when the Data Protection Authority was told (art. 33). Once. `notifiedAt` lies between
 * awareness and now; a notice after 72 hours needs the reasons for the delay (art. 33(1)).
 */
export const recordBreachAuthorityNotice = command({
  name: "privacy.breach.authority_notice.record",
  input: z.object({
    breachId: z.uuid(),
    notifiedAt: z.coerce.date(),
    reference: z
      .string()
      .trim()
      .max(100)
      .optional()
      .transform((value) => (value ? value : null)),
    lateReason: optionalLong,
  }),
  output: z.object({ late: z.boolean() }),
  permission: PERMISSIONS.privacy.breachManage,
  async handler({ input, ctx }) {
    const breach = await lockedBreach(ctx, input.breachId);
    requireOpen(breach.status);
    if (breach.authorityNotifiedAt) throw conflict("privacy.breach_authority_already_notified");
    const at = input.notifiedAt.getTime();
    if (Number.isNaN(at) || at > ctx.now.getTime() || at < breach.awareAt.getTime()) {
      throw validationFailed("privacy.breach_notice_date_invalid", [
        { path: "notifiedAt", code: "privacy.breach_notice_date_invalid" },
      ]);
    }
    const late = at > breachAuthorityDueAt(breach.awareAt).getTime();
    if (late && !input.lateReason) {
      throw validationFailed("privacy.breach_late_reason_required", [
        { path: "lateReason", code: "privacy.breach_late_reason_required" },
      ]);
    }
    await ctx.tx
      .update(breaches)
      .set({
        authorityNotifiedAt: input.notifiedAt,
        authorityReference: input.reference,
        authorityLateReason: late ? input.lateReason : null,
        updatedAt: ctx.now,
      })
      .where(eq(breaches.id, breach.id));
    await addEvent(ctx, breach.id, "authority_notified", { note: late ? input.lateReason : null });
    await ctx.audit.record({
      action: PRIVACY_AUDIT.breachAuthorityNotified,
      entityType: "breach",
      entityId: breach.id,
      data: { breachId: breach.id, late },
    });
    return { late };
  },
});

/**
 * Records that the people concerned were told (art. 34(1)), or why they were not (an art. 34(3)
 * exemption). Exactly one of the two; once.
 */
export const recordBreachSubjectNotice = command({
  name: "privacy.breach.subject_notice.record",
  input: z.object({
    breachId: z.uuid(),
    notifiedAt: optionalDate,
    exemption: z
      .union([z.literal(""), z.enum(BREACH_SUBJECT_EXEMPTIONS)])
      .optional()
      .transform((value) => (value ? value : null)),
  }),
  permission: PERMISSIONS.privacy.breachManage,
  async handler({ input, ctx }) {
    const breach = await lockedBreach(ctx, input.breachId);
    requireOpen(breach.status);
    if (breach.subjectsNotifiedAt || breach.subjectsExemption) {
      throw conflict("privacy.breach_subjects_already_recorded");
    }
    if ((input.notifiedAt === null) === (input.exemption === null)) {
      throw validationFailed("privacy.breach_subject_notice_invalid", [
        { path: "notifiedAt", code: "privacy.breach_subject_notice_invalid" },
      ]);
    }
    if (input.notifiedAt) {
      const at = input.notifiedAt.getTime();
      if (Number.isNaN(at) || at > ctx.now.getTime() || at < breach.awareAt.getTime()) {
        throw validationFailed("privacy.breach_notice_date_invalid", [
          { path: "notifiedAt", code: "privacy.breach_notice_date_invalid" },
        ]);
      }
    }
    await ctx.tx
      .update(breaches)
      .set({
        subjectsNotifiedAt: input.notifiedAt,
        subjectsExemption: input.exemption,
        updatedAt: ctx.now,
      })
      .where(eq(breaches.id, breach.id));
    await addEvent(ctx, breach.id, "subjects_notified", { note: input.exemption });
    await ctx.audit.record({
      action: PRIVACY_AUDIT.breachSubjectsNotified,
      entityType: "breach",
      entityId: breach.id,
      data: { breachId: breach.id, exemption: input.exemption },
    });
  },
});

/**
 * Moves a breach to `contained` or `closed`. Closing needs a risk assessment and every notice that
 * risk requires (`privacy.breach_close_blocked`, with the missing steps).
 */
export const transitionBreach = command({
  name: "privacy.breach.transition",
  input: z.object({ breachId: z.uuid(), to: z.enum(BREACH_STATUSES) }),
  output: z.object({ status: z.enum(BREACH_STATUSES) }),
  permission: PERMISSIONS.privacy.breachManage,
  async handler({ input, ctx }) {
    const breach = await lockedBreach(ctx, input.breachId);
    if (!canMoveBreach(breach.status, input.to)) {
      throw conflict("privacy.breach_invalid_transition", { status: breach.status });
    }
    if (input.to === "closed") {
      const blockers = breachCloseBlockers(breach);
      if (blockers.length > 0)
        throw conflict("privacy.breach_close_blocked", { blockers: blockers.join(",") });
    }
    await ctx.tx
      .update(breaches)
      .set({
        status: input.to,
        closedAt: input.to === "closed" ? ctx.now : null,
        updatedAt: ctx.now,
      })
      .where(eq(breaches.id, breach.id));
    await addEvent(ctx, breach.id, "status", { fromStatus: breach.status, toStatus: input.to });
    await ctx.audit.record({
      action: PRIVACY_AUDIT.breachTransitioned,
      entityType: "breach",
      entityId: breach.id,
      data: { breachId: breach.id, from: breach.status, to: input.to },
    });
    return { status: input.to };
  },
});

// ---------------------------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------------------------

export interface BreachListItem {
  readonly id: string;
  readonly title: string;
  readonly awareAt: Date;
  readonly risk: BreachRisk;
  readonly status: BreachStatus;
  readonly authorityDueAt: Date;
  readonly authorityNotifiedAt: Date | null;
  /** Hours left to tell the authority; `null` when no longer relevant (told, `unlikely`, closed). */
  readonly hoursLeft: number | null;
  readonly authorityOverdue: boolean;
}

export interface BreachPage {
  readonly items: readonly BreachListItem[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  /** Open breaches past their 72 hours without a notice (all pages). */
  readonly overdueTotal: number;
  /** Breaches not closed (all pages). */
  readonly openTotal: number;
}

const authorityClock = (
  row: { risk: BreachRisk; awareAt: Date; authorityNotifiedAt: Date | null; status: BreachStatus },
  now: Date,
) => {
  const authorityDueAt = breachAuthorityDueAt(row.awareAt);
  const running = row.status !== "closed" && row.risk !== "unlikely" && !row.authorityNotifiedAt;
  return {
    authorityDueAt,
    hoursLeft: running ? hoursUntil(authorityDueAt, now) : null,
    authorityOverdue: row.status !== "closed" && isBreachAuthorityNoticeOverdue(row, now),
  };
};

/** The register, the ones still open first, then the newest. */
export const listBreaches = query({
  name: "privacy.breach.list",
  input: z.object({
    status: z.enum(BREACH_STATUSES).optional(),
    page: z.coerce.number().int().min(1).max(10_000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
  }),
  permission: PERMISSIONS.privacy.breachRead,
  async handler({ input, ctx }): Promise<BreachPage> {
    const where = input.status ? eq(breaches.status, input.status) : undefined;
    const [totalRow] = await ctx.tx.select({ n: count() }).from(breaches).where(where);
    const rows = await ctx.tx
      .select({
        id: breaches.id,
        title: breaches.title,
        awareAt: breaches.awareAt,
        risk: breaches.risk,
        status: breaches.status,
        authorityNotifiedAt: breaches.authorityNotifiedAt,
      })
      .from(breaches)
      .where(where)
      .orderBy(
        sql`CASE WHEN ${breaches.status} = 'closed' THEN 1 ELSE 0 END`,
        desc(breaches.awareAt),
        desc(breaches.id),
      )
      .limit(input.pageSize)
      .offset((input.page - 1) * input.pageSize);
    const open = await ctx.tx
      .select({
        risk: breaches.risk,
        awareAt: breaches.awareAt,
        authorityNotifiedAt: breaches.authorityNotifiedAt,
        status: breaches.status,
      })
      .from(breaches)
      .where(inArray(breaches.status, ["open", "contained"]));
    const overdueTotal = open.filter((row) =>
      isBreachAuthorityNoticeOverdue({ ...row, risk: row.risk as BreachRisk }, ctx.now),
    ).length;
    return {
      items: rows.map((row) => {
        const typed = { ...row, risk: row.risk as BreachRisk, status: row.status as BreachStatus };
        return { ...typed, ...authorityClock(typed, ctx.now) };
      }),
      total: Number(totalRow?.n ?? 0),
      page: input.page,
      pageSize: input.pageSize,
      overdueTotal,
      openTotal: open.length,
    };
  },
});

export interface BreachEventView {
  readonly id: string;
  readonly kind: BreachEventKind;
  readonly fromStatus: BreachStatus | null;
  readonly toStatus: BreachStatus | null;
  readonly risk: BreachRisk | null;
  readonly note: string | null;
  readonly actorType: string;
  readonly actorId: string;
  readonly at: Date;
}

export interface BreachView {
  readonly id: string;
  readonly title: string;
  readonly awareAt: Date;
  readonly occurredAt: Date | null;
  readonly natures: readonly BreachNature[];
  readonly dataCategories: readonly PersonalDataCategory[];
  readonly description: string;
  readonly subjectsApprox: number | null;
  readonly recordsApprox: number | null;
  readonly consequences: string | null;
  readonly measures: string | null;
  readonly risk: BreachRisk;
  readonly riskReason: string | null;
  readonly status: BreachStatus;
  readonly authorityDueAt: Date;
  readonly hoursLeft: number | null;
  readonly authorityOverdue: boolean;
  readonly authorityNotifiedAt: Date | null;
  readonly authorityReference: string | null;
  readonly authorityLateReason: string | null;
  /** Whether the notice was sent after the 72 hours. `null` until sent. */
  readonly authorityLate: boolean | null;
  readonly subjectsNotifiedAt: Date | null;
  readonly subjectsExemption: BreachSubjectExemption | null;
  readonly needsAuthorityNotice: boolean;
  readonly needsSubjectNotice: boolean;
  readonly nextStatuses: readonly BreachStatus[];
  /** Why it cannot close yet (error codes); empty when it may. */
  readonly closeBlockers: readonly string[];
  readonly createdAt: Date;
  readonly closedAt: Date | null;
  readonly events: readonly BreachEventView[];
}

export const getBreach = query({
  name: "privacy.breach.get",
  input: z.object({ breachId: z.uuid() }),
  permission: PERMISSIONS.privacy.breachRead,
  async handler({ input, ctx }): Promise<BreachView> {
    const [row] = await ctx.tx.select().from(breaches).where(eq(breaches.id, input.breachId));
    if (!row) throw notFound("privacy.breach_not_found");
    const events = await ctx.tx
      .select()
      .from(breachEvents)
      .where(eq(breachEvents.breachId, row.id))
      .orderBy(asc(breachEvents.at), asc(breachEvents.id));
    const risk = row.risk as BreachRisk;
    const status = row.status as BreachStatus;
    const typed = { ...row, risk, status };
    const clock = authorityClock(typed, ctx.now);
    return {
      id: row.id,
      title: row.title,
      awareAt: row.awareAt,
      occurredAt: row.occurredAt,
      natures: row.natures as BreachNature[],
      dataCategories: row.dataCategories as PersonalDataCategory[],
      description: row.description,
      subjectsApprox: row.subjectsApprox,
      recordsApprox: row.recordsApprox,
      consequences: row.consequences,
      measures: row.measures,
      risk,
      riskReason: row.riskReason,
      status,
      ...clock,
      authorityNotifiedAt: row.authorityNotifiedAt,
      authorityReference: row.authorityReference,
      authorityLateReason: row.authorityLateReason,
      authorityLate: row.authorityNotifiedAt
        ? row.authorityNotifiedAt.getTime() > clock.authorityDueAt.getTime()
        : null,
      subjectsNotifiedAt: row.subjectsNotifiedAt,
      subjectsExemption: row.subjectsExemption as BreachSubjectExemption | null,
      needsAuthorityNotice: breachNeedsAuthorityNotice(risk),
      needsSubjectNotice: breachNeedsSubjectNotice(risk),
      nextStatuses: nextBreachStatuses(status),
      closeBlockers: breachCloseBlockers(typed),
      createdAt: row.createdAt,
      closedAt: row.closedAt,
      events: events.map((event) => ({
        id: event.id,
        kind: event.kind as BreachEventKind,
        fromStatus: event.fromStatus as BreachStatus | null,
        toStatus: event.toStatus as BreachStatus | null,
        risk: event.risk as BreachRisk | null,
        note: event.note,
        actorType: event.actorType,
        actorId: event.actorId,
        at: event.at,
      })),
    };
  },
});
