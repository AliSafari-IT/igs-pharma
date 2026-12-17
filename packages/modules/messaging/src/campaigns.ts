import { type EmailCategory, needsMarketingConsent } from "@igs/config";
import { newId } from "@igs/db/ids";
import {
  type Tx,
  command,
  conflict,
  defineEvent,
  forbidden,
  notFound,
  query,
  validationFailed,
} from "@igs/kernel";
import { identitySchema } from "@igs/module-identity";
import { privacySchema } from "@igs/module-privacy";
import { PERMISSIONS } from "@igs/rbac";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";

import { MESSAGING_AUDIT } from "./audit";
import {
  type CampaignAudience,
  type CampaignStatus,
  type SkipReason,
  campaigns,
  deliveries,
  templates,
} from "./schema";

/**
 * A campaign is ready to go: the worker sends its pending deliveries. Ids only (D-020). A scheduled
 * campaign publishes nothing; the worker's dispatch job starts it when it is due.
 */
export const CampaignQueued = defineEvent(
  "messaging.campaign.queued",
  1,
  z.object({ campaignId: z.uuid() }),
);

const MAX_ADDRESSES = 500;
const EMAIL = /^[^\s@<>,;"\\]+@[^\s@<>,;"\\]+\.[^\s@<>,;"\\]+$/;

/** The addresses of a list, trimmed, lower-cased and de-duplicated; the invalid ones by position. */
export function normaliseAddresses(addresses: readonly string[]): {
  readonly valid: string[];
  readonly invalid: number[];
} {
  const valid = new Set<string>();
  const invalid: number[] = [];
  addresses.forEach((raw, i) => {
    const value = raw.trim().toLowerCase();
    if (value === "") return;
    if (value.length > 254 || !EMAIL.test(value)) invalid.push(i);
    else valid.add(value);
  });
  return { valid: [...valid], invalid };
}

type Reader = Pick<Tx, "select" | "execute">;

/** Who a send reaches, before anything is written. */
export interface AudiencePreview {
  readonly recipients: number;
  /** Addresses in the list that belong to no active customer. */
  readonly unknownAddresses: number;
  /** Customers left out because a commercial mail needs their `marketing_email` consent. */
  readonly withoutConsent: number;
}

/** The SQL test "this customer's latest `marketing_email` consent is granted". */
const { users } = identitySchema;
const { consentEvents } = privacySchema;
const consentGranted = sql`(
  SELECT ${consentEvents.granted} FROM ${consentEvents}
  WHERE ${consentEvents.subjectRef} = lower(${users.email}::text)
    AND ${consentEvents.purpose} = 'marketing_email'
  ORDER BY ${consentEvents.at} DESC, ${consentEvents.id} DESC
  LIMIT 1
) IS TRUE`;

/**
 * The active customers an audience reaches (ids), the list's unknown addresses, and how many were
 * left out for want of consent. Staff accounts are never in an audience.
 */
async function resolveRecipients(
  db: Reader,
  input: {
    readonly category: EmailCategory;
    readonly audience: "addresses" | "all_customers";
    readonly addresses: readonly string[];
  },
): Promise<{
  readonly userIds: string[];
  readonly unknown: number;
  readonly withoutConsent: number;
}> {
  const base = and(eq(users.kind, "customer"), eq(users.status, "active"));
  const scope =
    input.audience === "addresses"
      ? input.addresses.length === 0
        ? sql`false`
        : inArray(sql`lower(${users.email}::text)`, [...input.addresses])
      : undefined;
  const rows = await db
    .select({
      id: users.id,
      email: sql<string>`lower(${users.email}::text)`,
      consent: consentGranted.mapWith(Boolean),
    })
    .from(users)
    .where(and(base, scope));
  const marketing = needsMarketingConsent(input.category);
  const reached = marketing ? rows.filter((r) => r.consent) : rows;
  const found = new Set(rows.map((r) => r.email));
  return {
    userIds: reached.map((r) => r.id),
    unknown:
      input.audience === "addresses" ? input.addresses.filter((a) => !found.has(a)).length : 0,
    withoutConsent: rows.length - reached.length,
  };
}

const audienceInput = z.discriminatedUnion("audience", [
  z.object({
    audience: z.literal("addresses"),
    addresses: z.array(z.string().max(320)).min(1).max(MAX_ADDRESSES),
  }),
  z.object({ audience: z.literal("all_customers") }),
]);

/** A template that may be sent by hand: exists, not archived, switched on, not a system mail. */
async function sendableTemplate(
  db: Reader,
  templateId: string,
  { allowSystem }: { readonly allowSystem: boolean },
): Promise<{ readonly category: EmailCategory }> {
  const [row] = await db
    .select({
      category: templates.category,
      enabled: templates.enabled,
      archived: templates.archived,
    })
    .from(templates)
    .where(eq(templates.id, templateId));
  if (!row) throw notFound("messaging.template_not_found");
  if (row.archived) throw conflict("messaging.template_archived");
  if (!allowSystem && (row.category === "system" || !row.enabled)) {
    throw conflict("messaging.template_not_sendable");
  }
  return { category: row.category as EmailCategory };
}

function addressesOrThrow(addresses: readonly string[]): string[] {
  const { valid, invalid } = normaliseAddresses(addresses);
  if (invalid.length > 0) {
    throw validationFailed(
      "messaging.addresses_invalid",
      invalid.map((i) => ({ path: `addresses.${i}`, code: "invalid_email" })),
    );
  }
  if (valid.length === 0) {
    throw validationFailed("messaging.addresses_invalid", [
      { path: "addresses", code: "required" },
    ]);
  }
  return valid;
}

/** How many customers a send would reach, before sending (the confirm step of the form). */
export const previewAudience = query({
  name: "messaging.campaign.preview",
  input: z.intersection(z.object({ templateId: z.uuid() }), audienceInput),
  permission: PERMISSIONS.messaging.campaignsSend,
  async handler({ input, ctx }): Promise<AudiencePreview> {
    const { category } = await sendableTemplate(ctx.tx, input.templateId, { allowSystem: false });
    const resolved = await resolveRecipients(ctx.tx, {
      category,
      audience: input.audience,
      addresses: input.audience === "addresses" ? addressesOrThrow(input.addresses) : [],
    });
    return {
      recipients: resolved.userIds.length,
      unknownAddresses: resolved.unknown,
      withoutConsent: resolved.withoutConsent,
    };
  },
});

const shopUrlInput = z
  .string()
  .url()
  .max(500)
  .refine((v) => /^https?:\/\//.test(v), "http(s) only")
  .nullable()
  .default(null);

async function insertCampaign(
  tx: Tx,
  values: {
    readonly templateId: string;
    readonly audience: CampaignAudience;
    readonly scheduledAt: Date;
    readonly shopUrl: string | null;
    readonly userIds: readonly string[];
    readonly unknown: number;
    readonly actor: { readonly type: string; readonly id: string };
    readonly now: Date;
  },
): Promise<string> {
  const [row] = await tx
    .insert(campaigns)
    .values({
      templateId: values.templateId,
      audience: values.audience,
      status: "scheduled",
      scheduledAt: values.scheduledAt,
      shopUrl: values.shopUrl ? new URL(values.shopUrl).origin : null,
      recipients: values.userIds.length,
      unknownAddresses: values.unknown,
      createdByType: values.actor.type,
      createdById: values.actor.id,
      createdAt: values.now,
    })
    .returning({ id: campaigns.id });
  if (!row) throw new Error("messaging.campaign: the insert returned no row");
  for (let i = 0; i < values.userIds.length; i += 500) {
    await tx.insert(deliveries).values(
      values.userIds.slice(i, i + 500).map((userId) => ({
        id: newId(),
        campaignId: row.id,
        templateId: values.templateId,
        userId,
        createdAt: values.now,
      })),
    );
  }
  return row.id;
}

/**
 * Sends a template to customers: by address (one or a list) or every active customer, now or at
 * `scheduledAt`. The recipients are chosen here, in this transaction (one pending delivery each); a
 * commercial template reaches only the customers whose latest `marketing_email` consent is granted.
 * The worker sends (D-019) and checks again, per mail, that the customer is still active and still
 * consents. Nobody to send to: `messaging.no_recipients`. Audited with counts only, never addresses.
 */
export const createCampaign = command({
  name: "messaging.campaign.create",
  input: z.intersection(
    z.object({
      templateId: z.uuid(),
      scheduledAt: z.coerce.date().nullable().default(null),
      shopUrl: shopUrlInput,
    }),
    audienceInput,
  ),
  output: z.object({
    campaignId: z.uuid(),
    recipients: z.number().int(),
    unknownAddresses: z.number().int(),
    withoutConsent: z.number().int(),
  }),
  permission: PERMISSIONS.messaging.campaignsSend,
  async handler({ input, ctx }) {
    const { category } = await sendableTemplate(ctx.tx, input.templateId, { allowSystem: false });
    const scheduledAt =
      input.scheduledAt && input.scheduledAt.getTime() > ctx.now.getTime()
        ? input.scheduledAt
        : ctx.now;
    if (scheduledAt.getTime() - ctx.now.getTime() > 366 * 24 * 60 * 60 * 1000) {
      throw validationFailed("messaging.campaign_invalid", [
        { path: "scheduledAt", code: "too_far" },
      ]);
    }
    const resolved = await resolveRecipients(ctx.tx, {
      category,
      audience: input.audience,
      addresses: input.audience === "addresses" ? addressesOrThrow(input.addresses) : [],
    });
    if (resolved.userIds.length === 0) {
      throw conflict("messaging.no_recipients", {
        unknownAddresses: resolved.unknown,
        withoutConsent: resolved.withoutConsent,
      });
    }
    const campaignId = await insertCampaign(ctx.tx, {
      templateId: input.templateId,
      audience: input.audience,
      scheduledAt,
      shopUrl: input.shopUrl,
      userIds: resolved.userIds,
      unknown: resolved.unknown,
      actor: ctx.actor,
      now: ctx.now,
    });
    if (scheduledAt.getTime() <= ctx.now.getTime()) {
      await ctx.outbox.publish(CampaignQueued, { campaignId });
    }
    await ctx.audit.record({
      action: MESSAGING_AUDIT.campaignCreate,
      entityType: "mail_campaign",
      entityId: campaignId,
      data: {
        templateId: input.templateId,
        category,
        audience: input.audience,
        recipients: resolved.userIds.length,
        unknownAddresses: resolved.unknown,
        scheduled: scheduledAt.getTime() > ctx.now.getTime(),
      },
    });
    return {
      campaignId,
      recipients: resolved.userIds.length,
      unknownAddresses: resolved.unknown,
      withoutConsent: resolved.withoutConsent,
    };
  },
});

/**
 * Sends a template, as it is now, to the staff member who asks (a test, `audience = test`): any
 * template, a system one or one switched off included, without the consent rule. Staff only.
 */
export const sendTestEmail = command({
  name: "messaging.campaign.test",
  input: z.object({ templateId: z.uuid(), shopUrl: shopUrlInput }),
  output: z.object({ campaignId: z.uuid() }),
  permission: PERMISSIONS.messaging.templatesManage,
  async handler({ input, ctx }) {
    if (ctx.actor.type !== "user" || ctx.actor.kind !== "staff") {
      throw forbidden("messaging.test_staff_only");
    }
    const { category } = await sendableTemplate(ctx.tx, input.templateId, { allowSystem: true });
    const campaignId = await insertCampaign(ctx.tx, {
      templateId: input.templateId,
      audience: "test",
      scheduledAt: ctx.now,
      shopUrl: input.shopUrl,
      userIds: [ctx.actor.id],
      unknown: 0,
      actor: ctx.actor,
      now: ctx.now,
    });
    await ctx.outbox.publish(CampaignQueued, { campaignId });
    await ctx.audit.record({
      action: MESSAGING_AUDIT.campaignCreate,
      entityType: "mail_campaign",
      entityId: campaignId,
      data: {
        templateId: input.templateId,
        category,
        audience: "test",
        recipients: 1,
        unknownAddresses: 0,
        scheduled: false,
      },
    });
    return { campaignId };
  },
});

/**
 * Cancels a scheduled send, or stops one that is running: every mail not yet sent is skipped
 * (`cancelled`). A finished send cannot be cancelled (`messaging.campaign_finished`).
 */
export const cancelCampaign = command({
  name: "messaging.campaign.cancel",
  input: z.object({ id: z.uuid() }),
  output: z.object({ stopped: z.number().int() }),
  permission: PERMISSIONS.messaging.campaignsSend,
  async handler({ input, ctx }) {
    const [row] = await ctx.tx
      .select({ status: campaigns.status })
      .from(campaigns)
      .where(eq(campaigns.id, input.id))
      .for("update");
    if (!row) throw notFound("messaging.campaign_not_found");
    if (row.status !== "scheduled" && row.status !== "sending") {
      throw conflict("messaging.campaign_finished");
    }
    const stopped = await ctx.tx
      .update(deliveries)
      .set({ status: "skipped", skipReason: "cancelled" })
      .where(and(eq(deliveries.campaignId, input.id), eq(deliveries.status, "pending")))
      .returning({ id: deliveries.id });
    await ctx.tx
      .update(campaigns)
      .set({ status: "cancelled", cancelledAt: ctx.now, finishedAt: ctx.now })
      .where(eq(campaigns.id, input.id));
    await ctx.audit.record({
      action: MESSAGING_AUDIT.campaignCancel,
      entityType: "mail_campaign",
      entityId: input.id,
      data: { stopped: stopped.length },
    });
    return { stopped: stopped.length };
  },
});

/** The delivery counts of a campaign. */
export interface DeliveryCounts {
  readonly pending: number;
  readonly sent: number;
  readonly skipped: number;
  readonly failed: number;
}

export interface CampaignSummary {
  readonly id: string;
  readonly templateId: string;
  readonly templateName: string;
  readonly category: EmailCategory;
  readonly audience: CampaignAudience;
  readonly status: CampaignStatus;
  readonly scheduledAt: Date;
  readonly createdAt: Date;
  readonly finishedAt: Date | null;
  readonly recipients: number;
  readonly unknownAddresses: number;
  readonly counts: DeliveryCounts;
}

export interface CampaignView extends CampaignSummary {
  readonly startedAt: Date | null;
  readonly cancelledAt: Date | null;
  readonly createdById: string;
  /** Skipped deliveries per reason. */
  readonly skipReasons: Readonly<Partial<Record<SkipReason, number>>>;
}

const countsOf = sql<DeliveryCounts>`(
  SELECT json_build_object(
    'pending', count(*) FILTER (WHERE d.status = 'pending'),
    'sent', count(*) FILTER (WHERE d.status = 'sent'),
    'skipped', count(*) FILTER (WHERE d.status = 'skipped'),
    'failed', count(*) FILTER (WHERE d.status = 'failed'))
  FROM messaging.deliveries d WHERE d.campaign_id = ${campaigns.id}
)`;

const summaryColumns = {
  id: campaigns.id,
  templateId: campaigns.templateId,
  templateName: templates.name,
  category: templates.category,
  audience: campaigns.audience,
  status: campaigns.status,
  scheduledAt: campaigns.scheduledAt,
  createdAt: campaigns.createdAt,
  finishedAt: campaigns.finishedAt,
  recipients: campaigns.recipients,
  unknownAddresses: campaigns.unknownAddresses,
  counts: countsOf,
};

type SummaryRow = {
  [K in keyof typeof summaryColumns]: unknown;
};

const toSummary = (r: SummaryRow & { counts: DeliveryCounts }): CampaignSummary => ({
  id: r.id as string,
  templateId: r.templateId as string,
  templateName: r.templateName as string,
  category: r.category as EmailCategory,
  audience: r.audience as CampaignAudience,
  status: r.status as CampaignStatus,
  scheduledAt: r.scheduledAt as Date,
  createdAt: r.createdAt as Date,
  finishedAt: (r.finishedAt as Date | null) ?? null,
  recipients: r.recipients as number,
  unknownAddresses: r.unknownAddresses as number,
  counts: {
    pending: Number(r.counts?.pending ?? 0),
    sent: Number(r.counts?.sent ?? 0),
    skipped: Number(r.counts?.skipped ?? 0),
    failed: Number(r.counts?.failed ?? 0),
  },
});

/** The latest sends, newest first (test sends included, marked by their audience). */
export const listCampaigns = query({
  name: "messaging.campaign.list",
  input: z.object({
    limit: z.number().int().min(1).max(100).default(25),
    templateId: z.uuid().optional(),
  }),
  permission: PERMISSIONS.messaging.read,
  async handler({ input, ctx }): Promise<CampaignSummary[]> {
    const rows = await ctx.tx
      .select(summaryColumns)
      .from(campaigns)
      .innerJoin(templates, eq(templates.id, campaigns.templateId))
      .where(input.templateId ? eq(campaigns.templateId, input.templateId) : undefined)
      .orderBy(desc(campaigns.createdAt), desc(campaigns.id))
      .limit(input.limit);
    return rows.map(toSummary);
  },
});

/** One send with its counts (`messaging.campaign_not_found`). */
export const getCampaign = query({
  name: "messaging.campaign.get",
  input: z.object({ id: z.uuid() }),
  permission: PERMISSIONS.messaging.read,
  async handler({ input, ctx }): Promise<CampaignView> {
    const [row] = await ctx.tx
      .select({
        ...summaryColumns,
        startedAt: campaigns.startedAt,
        cancelledAt: campaigns.cancelledAt,
        createdById: campaigns.createdById,
      })
      .from(campaigns)
      .innerJoin(templates, eq(templates.id, campaigns.templateId))
      .where(eq(campaigns.id, input.id));
    if (!row) throw notFound("messaging.campaign_not_found");
    const reasons = await ctx.tx
      .select({ reason: deliveries.skipReason, n: sql<number>`count(*)::int` })
      .from(deliveries)
      .where(and(eq(deliveries.campaignId, input.id), eq(deliveries.status, "skipped")))
      .groupBy(deliveries.skipReason);
    return {
      ...toSummary(row),
      startedAt: row.startedAt,
      cancelledAt: row.cancelledAt,
      createdById: row.createdById,
      skipReasons: Object.fromEntries(
        reasons.filter((r) => r.reason).map((r) => [r.reason as SkipReason, Number(r.n)]),
      ),
    };
  },
});

/** How many customers would get each kind of mail, for the overview. */
export interface AudienceSizes {
  readonly activeCustomers: number;
  readonly marketingOptIn: number;
}

export const getAudienceSizes = query({
  name: "messaging.audience.sizes",
  input: z.object({}),
  permission: PERMISSIONS.messaging.read,
  async handler({ ctx }): Promise<AudienceSizes> {
    const [row] = await ctx.tx
      .select({
        active: sql<number>`count(*)::int`,
        optIn: sql<number>`count(*) FILTER (WHERE ${consentGranted})::int`,
      })
      .from(users)
      .where(and(eq(users.kind, "customer"), eq(users.status, "active")));
    return { activeCustomers: Number(row?.active ?? 0), marketingOptIn: Number(row?.optIn ?? 0) };
  },
});
