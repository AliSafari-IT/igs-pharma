import { newId } from "@igs/db/ids";
import { command, conflict, notFound, query } from "@igs/kernel";
import { PERMISSIONS } from "@igs/rbac";
import { asc, eq, max } from "drizzle-orm";
import { z } from "zod";

import { PRIVACY_AUDIT } from "./audit";
import {
  ART9_CONDITIONS,
  type Art9Condition,
  LAWFUL_BASES,
  type LawfulBasis,
  PERSONAL_DATA_CATEGORIES,
  type PersonalDataCategory,
} from "./domain";
import { processingActivities } from "./schema";

/**
 * The register of processing activities (GDPR art. 30(1)), kept by the pharmacy as controller and
 * shown to the Data Protection Authority on request (art. 30(4)). One row per purpose. Archived,
 * never deleted, so the register's history stays (accountability, art. 5(2)).
 */

const line = z.string().trim().min(1).max(200);
const block = z.string().trim().min(1).max(2000);

const fields = {
  name: line,
  purpose: block,
  lawfulBasis: z.enum(LAWFUL_BASES),
  art9Condition: z
    .union([z.literal(""), z.enum(ART9_CONDITIONS)])
    .optional()
    .transform((value) => (value ? value : null)),
  dataSubjects: line,
  dataCategories: z.array(z.enum(PERSONAL_DATA_CATEGORIES)).min(1),
  recipients: block,
  transfers: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .transform((value) => (value ? value : null)),
  retention: block,
  security: block,
};

const unique = <T>(values: readonly T[]): T[] => [...new Set(values)];

export const createProcessingActivity = command({
  name: "privacy.register.activity.create",
  input: z.object(fields),
  output: z.object({ activityId: z.uuid() }),
  permission: PERMISSIONS.privacy.registerManage,
  async handler({ input, ctx }) {
    const [last] = await ctx.tx
      .select({ position: max(processingActivities.position) })
      .from(processingActivities);
    const activityId = newId();
    await ctx.tx.insert(processingActivities).values({
      id: activityId,
      ...input,
      dataCategories: unique(input.dataCategories),
      position: (last?.position ?? 0) + 1,
      updatedBy: ctx.actor.id,
      createdAt: ctx.now,
      updatedAt: ctx.now,
    });
    await ctx.audit.record({
      action: PRIVACY_AUDIT.activityCreated,
      entityType: "processing_activity",
      entityId: activityId,
      data: { activityId, lawfulBasis: input.lawfulBasis },
    });
    return { activityId };
  },
});

export const updateProcessingActivity = command({
  name: "privacy.register.activity.update",
  input: z.object({ activityId: z.uuid(), ...fields }),
  permission: PERMISSIONS.privacy.registerManage,
  async handler({ input, ctx }) {
    const { activityId, ...values } = input;
    const [row] = await ctx.tx
      .select({ id: processingActivities.id, archivedAt: processingActivities.archivedAt })
      .from(processingActivities)
      .where(eq(processingActivities.id, activityId))
      .for("update");
    if (!row) throw notFound("privacy.activity_not_found");
    if (row.archivedAt) throw conflict("privacy.activity_archived");
    await ctx.tx
      .update(processingActivities)
      .set({
        ...values,
        dataCategories: unique(values.dataCategories),
        updatedBy: ctx.actor.id,
        updatedAt: ctx.now,
      })
      .where(eq(processingActivities.id, activityId));
    await ctx.audit.record({
      action: PRIVACY_AUDIT.activityUpdated,
      entityType: "processing_activity",
      entityId: activityId,
      data: { activityId, lawfulBasis: input.lawfulBasis },
    });
  },
});

/** Takes an activity the pharmacy no longer carries out out of the register (it stays, archived). */
export const archiveProcessingActivity = command({
  name: "privacy.register.activity.archive",
  input: z.object({ activityId: z.uuid() }),
  permission: PERMISSIONS.privacy.registerManage,
  async handler({ input, ctx }) {
    const [row] = await ctx.tx
      .select({ id: processingActivities.id, archivedAt: processingActivities.archivedAt })
      .from(processingActivities)
      .where(eq(processingActivities.id, input.activityId))
      .for("update");
    if (!row) throw notFound("privacy.activity_not_found");
    if (row.archivedAt) throw conflict("privacy.activity_archived");
    await ctx.tx
      .update(processingActivities)
      .set({ archivedAt: ctx.now, updatedBy: ctx.actor.id, updatedAt: ctx.now })
      .where(eq(processingActivities.id, input.activityId));
    await ctx.audit.record({
      action: PRIVACY_AUDIT.activityArchived,
      entityType: "processing_activity",
      entityId: input.activityId,
      data: { activityId: input.activityId },
    });
  },
});

export interface ProcessingActivityView {
  readonly id: string;
  readonly name: string;
  readonly purpose: string;
  readonly lawfulBasis: LawfulBasis;
  readonly art9Condition: Art9Condition | null;
  readonly dataSubjects: string;
  readonly dataCategories: readonly PersonalDataCategory[];
  readonly recipients: string;
  readonly transfers: string | null;
  readonly retention: string;
  readonly security: string;
  readonly position: number;
  readonly archivedAt: Date | null;
  readonly updatedBy: string;
  readonly updatedAt: Date;
}

const asView = (row: typeof processingActivities.$inferSelect): ProcessingActivityView => ({
  id: row.id,
  name: row.name,
  purpose: row.purpose,
  lawfulBasis: row.lawfulBasis as LawfulBasis,
  art9Condition: row.art9Condition as Art9Condition | null,
  dataSubjects: row.dataSubjects,
  dataCategories: row.dataCategories as PersonalDataCategory[],
  recipients: row.recipients,
  transfers: row.transfers,
  retention: row.retention,
  security: row.security,
  position: row.position,
  archivedAt: row.archivedAt,
  updatedBy: row.updatedBy,
  updatedAt: row.updatedAt,
});

/** The register in its order; archived activities only when asked for. */
export const listProcessingActivities = query({
  name: "privacy.register.activity.list",
  input: z.object({ includeArchived: z.boolean().default(false) }),
  permission: PERMISSIONS.privacy.registerRead,
  async handler({ input, ctx }): Promise<readonly ProcessingActivityView[]> {
    const rows = await ctx.tx
      .select()
      .from(processingActivities)
      .orderBy(asc(processingActivities.position), asc(processingActivities.id));
    return rows.filter((row) => input.includeArchived || !row.archivedAt).map(asView);
  },
});

export const getProcessingActivity = query({
  name: "privacy.register.activity.get",
  input: z.object({ activityId: z.uuid() }),
  permission: PERMISSIONS.privacy.registerRead,
  async handler({ input, ctx }): Promise<ProcessingActivityView> {
    const [row] = await ctx.tx
      .select()
      .from(processingActivities)
      .where(eq(processingActivities.id, input.activityId));
    if (!row) throw notFound("privacy.activity_not_found");
    return asView(row);
  },
});

const CSV_COLUMNS: readonly [string, (a: ProcessingActivityView) => string][] = [
  ["Name", (a) => a.name],
  ["Purpose", (a) => a.purpose],
  ["Lawful basis (art. 6)", (a) => a.lawfulBasis],
  ["Art. 9 condition", (a) => a.art9Condition ?? ""],
  ["Data subjects", (a) => a.dataSubjects],
  ["Data categories", (a) => a.dataCategories.join("; ")],
  ["Recipients", (a) => a.recipients],
  ["Transfers outside the EEA", (a) => a.transfers ?? "None"],
  ["Retention", (a) => a.retention],
  ["Security measures", (a) => a.security],
  ["Last updated", (a) => a.updatedAt.toISOString()],
];

/**
 * One CSV cell: quoted, quotes doubled, and a leading `= + - @` (or tab/CR) neutralised with an
 * apostrophe so a spreadsheet never runs it as a formula (REQ-OPS-10, CSV formula safety).
 */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

/** The register as CSV (art. 30(4): made available to the authority on request). */
export function processingRegisterCsv(
  activities: readonly ProcessingActivityView[],
  controller: string,
): string {
  const rows = [
    [csvCell("Controller"), csvCell(controller)].join(","),
    "",
    CSV_COLUMNS.map(([title]) => csvCell(title)).join(","),
    ...activities.map((activity) => CSV_COLUMNS.map(([, get]) => csvCell(get(activity))).join(",")),
  ];
  return `${rows.join("\r\n")}\r\n`;
}
