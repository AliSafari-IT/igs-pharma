import {
  type EmailCategory,
  type EmailFooter,
  type EmailVariables,
  type RenderedEmail,
  SAMPLE_EMAIL_VARIABLES,
  SYSTEM_EMAILS,
  SYSTEM_EMAIL_TEXTS,
  type SystemEmailKey,
  isSystemEmailKey,
  needsMarketingConsent,
  renderEmail,
} from "@igs/config";
import { newId } from "@igs/db/ids";
import {
  type KernelRuntime,
  type OutboxEnvelope,
  type QueueAdmin,
  assertQueuesExist,
  getKernelRuntime,
} from "@igs/kernel";
import { CustomerRegistered, identitySchema } from "@igs/module-identity";
import { loadPharmacyDetails } from "@igs/module-pharmacy";
import { privacySchema } from "@igs/module-privacy";
import { and, asc, eq, gte, inArray, isNull, lt, lte, or, sql } from "drizzle-orm";

import { CampaignQueued } from "./campaigns";
import { type MailInlineImage, type TemplateLook, lookOf, resolveLogo } from "./images";
import { campaigns, deliveries, templates } from "./schema";
import { loadTexts } from "./templates";

/**
 * The worker side of the e-mail centre (igs-pharma#298, D-019): a delivery row is one mail to one
 * customer; the worker claims a few at a time, renders each with the template as it is now, checks
 * the customer may still get it, sends through the injected sender (this module never imports the
 * mail package) and records the outcome. The claim is a lease (`claimed_at`, via `attempts`): two
 * workers never send the same mail, and a mail whose worker died is picked up again later.
 *
 * At-least-once, as for the account mails: a crash between the send and the update sends again.
 */
export const MESSAGING_JOBS = {
  /** Starts due scheduled sends and resumes unfinished ones, every minute. */
  dispatch: {
    queue: "messaging.campaigns.dispatch",
    deadLetterQueue: "messaging.campaigns.dispatch.failed",
    cron: "* * * * *",
  },
  timezone: "Europe/Brussels",
  retryLimit: 2,
  retryDelaySeconds: 30,
  /** Mails claimed at once. */
  batch: 25,
  /** A claimed mail not finished in this time is claimed again. */
  leaseMs: 10 * 60 * 1000,
  /** Attempts before a mail is marked `failed`. */
  maxAttempts: 3,
} as const;

/** One rendered mail, as the worker hands it to the sender: nothing here is logged. */
export interface EmailToSend {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
  readonly html: string;
  /** An uploaded logo sent inside the mail; the IGS-Pharma mark is added by the mailer. */
  readonly inlineImages?: readonly MailInlineImage[];
}

export type EmailSender = (mail: EmailToSend) => Promise<void>;

/** The worker's settings for the mails it sends without a campaign (the welcome mail). */
export interface MessagingSettings {
  /** The webshop's public origin; without it the system mails have no shop links. */
  readonly shopUrl?: string | undefined;
}

/** Reserved test domains (RFC 2606/6761): seeds and demos use them; nothing is sent there. */
const RESERVED_DOMAIN = /\.(test|example|invalid|localhost)$/i;

const { users } = identitySchema;
const { consentEvents } = privacySchema;

type Runtime = KernelRuntime;

async function footerOf(runtime: Runtime): Promise<EmailFooter> {
  const { identity } = await runtime.db.transaction((tx) => loadPharmacyDetails(tx));
  return {
    shopName: identity.name,
    street: identity.address.street,
    postalCode: identity.address.postalCode,
    city: identity.address.city,
    phone: identity.phone,
    email: identity.email,
    vatNumber: identity.vatNumber,
  };
}

/** Claims up to `batch` pending mails (of one campaign, or the system mails) for this worker. */
async function claim(runtime: Runtime, campaignId: string | null): Promise<string[]> {
  const { batch, leaseMs, maxAttempts } = MESSAGING_JOBS;
  const now = runtime.now();
  const staleBefore = new Date(now.getTime() - leaseMs);
  return runtime.db.transaction(async (tx) => {
    const free = await tx
      .select({ id: deliveries.id })
      .from(deliveries)
      .where(
        and(
          campaignId ? eq(deliveries.campaignId, campaignId) : isNull(deliveries.campaignId),
          eq(deliveries.status, "pending"),
          lt(deliveries.attempts, maxAttempts),
          or(isNull(deliveries.claimedAt), lt(deliveries.claimedAt, staleBefore)),
        ),
      )
      .orderBy(asc(deliveries.createdAt), asc(deliveries.id))
      .limit(batch)
      .for("update", { skipLocked: true });
    if (free.length === 0) return [];
    const ids = free.map((r) => r.id);
    await tx
      .update(deliveries)
      .set({ claimedAt: now, attempts: sql`${deliveries.attempts} + 1` })
      .where(inArray(deliveries.id, ids));
    return ids;
  });
}

export type DeliveryOutcome = "sent" | "skipped" | "failed" | "retry";

/**
 * Sends one claimed mail. `skipped` when it must not go (the send was cancelled, the customer is
 * gone or inactive, a commercial mail lost its consent, the system mail was switched off, a reserved
 * test address); `retry` when the send failed and attempts remain (the lease expires, it is claimed
 * again); `failed` after the last attempt. Never throws for a send error: one bad address must not
 * stop a campaign.
 */
export async function deliverOne(
  deliveryId: string,
  send: EmailSender,
  context: { readonly footer: EmailFooter; readonly settings: MessagingSettings },
  runtime: Runtime = getKernelRuntime(),
): Promise<DeliveryOutcome> {
  const [row] = await runtime.db.transaction((tx) =>
    tx
      .select({
        status: deliveries.status,
        attempts: deliveries.attempts,
        templateId: deliveries.templateId,
        systemKey: templates.systemKey,
        category: templates.category,
        enabled: templates.enabled,
        tone: templates.tone,
        logoMode: templates.logoMode,
        logoImageId: templates.logoImageId,
        logoSize: templates.logoSize,
        campaignStatus: campaigns.status,
        audience: campaigns.audience,
        shopUrl: campaigns.shopUrl,
        email: users.email,
        name: users.name,
        locale: users.locale,
        userStatus: users.status,
        kind: users.kind,
      })
      .from(deliveries)
      .innerJoin(templates, eq(templates.id, deliveries.templateId))
      .leftJoin(campaigns, eq(campaigns.id, deliveries.campaignId))
      .leftJoin(users, eq(users.id, deliveries.userId))
      .where(eq(deliveries.id, deliveryId)),
  );
  if (!row || row.status !== "pending") return "skipped";

  const finish = async (
    status: "sent" | "skipped" | "failed",
    skipReason: string | null = null,
  ): Promise<void> => {
    await runtime.db.transaction(async (tx) => {
      await tx
        .update(deliveries)
        .set({
          status,
          skipReason,
          claimedAt: null,
          ...(status === "sent" ? { sentAt: runtime.now() } : {}),
        })
        .where(and(eq(deliveries.id, deliveryId), eq(deliveries.status, "pending")));
    });
  };

  const isTest = row.audience === "test";
  const category = row.category as EmailCategory;
  if (row.campaignStatus === "cancelled") {
    await finish("skipped", "cancelled");
    return "skipped";
  }
  if (!row.email || row.userStatus !== "active" || (!isTest && row.kind !== "customer")) {
    await finish("skipped", "inactive");
    return "skipped";
  }
  const email = row.email;
  if (category === "system" && !row.enabled && !isTest) {
    await finish("skipped", "template_off");
    return "skipped";
  }
  if (RESERVED_DOMAIN.test(email)) {
    await finish("skipped", "reserved_address");
    return "skipped";
  }
  if (needsMarketingConsent(category) && !isTest) {
    const [latest] = await runtime.db.transaction((tx) =>
      tx
        .select({ granted: consentEvents.granted })
        .from(consentEvents)
        .where(
          and(
            eq(consentEvents.subjectRef, email.toLowerCase()),
            eq(consentEvents.purpose, "marketing_email"),
          ),
        )
        .orderBy(sql`${consentEvents.at} DESC, ${consentEvents.id} DESC`)
        .limit(1),
    );
    if (!latest?.granted) {
      await finish("skipped", "no_consent");
      return "skipped";
    }
  }

  const systemKey = row.systemKey && isSystemEmailKey(row.systemKey) ? row.systemKey : null;
  const shopUrl = row.shopUrl ?? context.settings.shopUrl;
  const look = lookOf(row);
  const logo = await runtime.db.transaction((tx) => resolveLogo(tx, look, "cid"));
  const rendered = renderEmail({
    category,
    locale: row.locale ?? "nl",
    texts: await runtime.db.transaction((tx) =>
      loadTexts(tx, { id: row.templateId, systemKey: row.systemKey }),
    ),
    name: row.name ?? "",
    footer: context.footer,
    shopUrl,
    // a test of an automatic mail shows made-up values (an order reference, a code)
    variables: isTest && systemKey ? sampleVariables(shopUrl) : undefined,
    reason: systemKey ? SYSTEM_EMAILS[systemKey].reason : undefined,
    look,
    logoSrc: logo.logoSrc,
    logoNatural: logo.logoNatural,
  });
  try {
    await send({
      to: email,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      ...(logo.inlineImages.length > 0 ? { inlineImages: logo.inlineImages } : {}),
    });
  } catch (error) {
    const last = row.attempts >= MESSAGING_JOBS.maxAttempts;
    runtime.logger.warn?.(
      {
        deliveryId,
        attempt: row.attempts,
        alarm: last ? "messaging.delivery_failed" : undefined,
        // the error's name and code only: an SMTP error may quote the address
        errorName: error instanceof Error ? error.name : "unknown",
      },
      "messaging.delivery.send_failed",
    );
    if (last) {
      await finish("failed");
      return "failed";
    }
    // leave it pending: the lease runs out and a later pass claims it again
    return "retry";
  }
  await finish("sent");
  return "sent";
}

/** A rendered automatic mail, with the uploaded logo to send inside it (if it has one). */
export interface RenderedSystemEmail extends RenderedEmail {
  readonly inlineImages?: readonly MailInlineImage[];
}

/** The made-up values of a test or a preview; the link goes to the shop when it is known. */
export function sampleVariables(shopUrl: string | undefined): EmailVariables {
  let link = SAMPLE_EMAIL_VARIABLES.link;
  try {
    if (shopUrl) link = new URL("/nl/account", new URL(shopUrl).origin).toString();
  } catch {
    // the sample link stays
  }
  return { ...SAMPLE_EMAIL_VARIABLES, link };
}

/**
 * Renders an automatic mail the other modules ask for (an account mail, an order mail) with the
 * words the owner saved in the e-mail centre, or its starter words, in the branded layout with the
 * logo. `null` when the owner switched it off (only mails that may be switched off). Throws
 * `messaging.value_missing` when a value the mail can never go without was not given (a code mail
 * without its code): such a mail must never go out.
 */
export async function renderSystemEmail(
  key: SystemEmailKey,
  input: {
    readonly locale: string;
    readonly name: string;
    readonly variables: EmailVariables;
    readonly shopUrl?: string | undefined;
  },
  runtime: Runtime = getKernelRuntime(),
): Promise<RenderedSystemEmail | null> {
  const spec = SYSTEM_EMAILS[key];
  for (const variable of spec.required) {
    if (!input.variables[variable]?.trim()) throw new Error(`messaging.value_missing: ${key}`);
  }
  // a sign-in code is six digits, nothing else
  const code = input.variables.code;
  if (spec.required.includes("code") && !(code && /^[0-9]{6}$/.test(code))) {
    throw new Error(`messaging.value_missing: ${key}`);
  }
  const [template] = await runtime.db.transaction((tx) =>
    tx
      .select({
        id: templates.id,
        systemKey: templates.systemKey,
        enabled: templates.enabled,
        tone: templates.tone,
        logoMode: templates.logoMode,
        logoImageId: templates.logoImageId,
        logoSize: templates.logoSize,
      })
      .from(templates)
      .where(eq(templates.systemKey, key)),
  );
  if (template && !template.enabled && spec.canSwitchOff) return null;
  const texts = template
    ? await runtime.db.transaction((tx) => loadTexts(tx, template))
    : SYSTEM_EMAIL_TEXTS[key];
  // no row yet (a fresh database before its migrations ran): the starter look
  const look: TemplateLook = template
    ? lookOf(template)
    : { tone: spec.tone, logoMode: "default", logoImageId: null, logoSize: 48 };
  const logo = await runtime.db.transaction((tx) => resolveLogo(tx, look, "cid"));
  const rendered = renderEmail({
    category: "system",
    locale: input.locale,
    texts,
    name: input.name,
    footer: await footerOf(runtime),
    shopUrl: input.shopUrl,
    variables: input.variables,
    reason: spec.reason,
    look,
    logoSrc: logo.logoSrc,
    logoNatural: logo.logoNatural,
  });
  return logo.inlineImages.length > 0 ? { ...rendered, inlineImages: logo.inlineImages } : rendered;
}

/** Sends the pending mails of a campaign (or the system mails, `null`) until none can be claimed. */
export async function drain(
  campaignId: string | null,
  send: EmailSender,
  settings: MessagingSettings,
  runtime: Runtime = getKernelRuntime(),
): Promise<Record<DeliveryOutcome, number>> {
  const tally: Record<DeliveryOutcome, number> = { sent: 0, skipped: 0, failed: 0, retry: 0 };
  let footer: EmailFooter | null = null;
  for (;;) {
    const ids = await claim(runtime, campaignId);
    if (ids.length === 0) break;
    footer ??= await footerOf(runtime);
    for (const id of ids) {
      tally[await deliverOne(id, send, { footer, settings }, runtime)] += 1;
    }
  }
  if (campaignId) await settleCampaign(campaignId, runtime);
  return tally;
}

/** Marks a sending campaign `sent` once nothing is pending any more. */
async function settleCampaign(campaignId: string, runtime: Runtime): Promise<void> {
  await runtime.db.transaction(async (tx) => {
    const [left] = await tx
      .select({ id: deliveries.id })
      .from(deliveries)
      .where(and(eq(deliveries.campaignId, campaignId), eq(deliveries.status, "pending")))
      .limit(1);
    if (left) return;
    await tx
      .update(campaigns)
      .set({ status: "sent", finishedAt: runtime.now() })
      .where(and(eq(campaigns.id, campaignId), eq(campaigns.status, "sending")));
  });
}

/** Moves a due `scheduled` campaign to `sending`; `false` when it is not (any more) due. */
async function start(campaignId: string, runtime: Runtime): Promise<boolean> {
  const now = runtime.now();
  return runtime.db.transaction(async (tx) => {
    const started = await tx
      .update(campaigns)
      .set({ status: "sending", startedAt: now })
      .where(
        and(
          eq(campaigns.id, campaignId),
          eq(campaigns.status, "scheduled"),
          lte(campaigns.scheduledAt, now),
        ),
      )
      .returning({ id: campaigns.id });
    if (started.length > 0) return true;
    const [row] = await tx
      .select({ status: campaigns.status })
      .from(campaigns)
      .where(eq(campaigns.id, campaignId));
    return row?.status === "sending";
  });
}

/** Starts and sends one campaign (the `messaging.campaign.queued` handler). */
export async function runCampaign(
  campaignId: string,
  send: EmailSender,
  settings: MessagingSettings,
  runtime: Runtime = getKernelRuntime(),
): Promise<void> {
  if (!(await start(campaignId, runtime))) return;
  const tally = await drain(campaignId, send, settings, runtime);
  runtime.logger.info?.({ campaignId, ...tally }, "messaging.campaign.ran");
}

/**
 * The minute job: starts every due scheduled send, resumes every unfinished one (a mail left for a
 * retry, a worker that stopped mid-send) and sends the waiting system mails.
 */
export async function runDispatch(
  send: EmailSender,
  settings: MessagingSettings,
  runtime: Runtime = getKernelRuntime(),
): Promise<void> {
  // a mail whose last attempt never finished (the worker stopped) is failed, so its send can end
  const staleBefore = new Date(runtime.now().getTime() - MESSAGING_JOBS.leaseMs);
  await runtime.db.transaction(async (tx) => {
    await tx
      .update(deliveries)
      .set({ status: "failed", claimedAt: null })
      .where(
        and(
          eq(deliveries.status, "pending"),
          gte(deliveries.attempts, MESSAGING_JOBS.maxAttempts),
          lt(deliveries.claimedAt, staleBefore),
        ),
      );
  });
  const due = await runtime.db.transaction((tx) =>
    tx
      .select({ id: campaigns.id })
      .from(campaigns)
      .where(
        or(
          and(eq(campaigns.status, "scheduled"), lte(campaigns.scheduledAt, runtime.now())),
          eq(campaigns.status, "sending"),
        ),
      )
      .orderBy(asc(campaigns.scheduledAt)),
  );
  for (const { id } of due) await runCampaign(id, send, settings, runtime);
  await drain(null, send, settings, runtime);
}

/**
 * Queues a system mail for a customer (at most once per customer and template) and sends it. Nothing
 * when the template is switched off: the welcome mail is not owed later.
 */
export async function sendSystemMail(
  key: SystemEmailKey,
  userId: string,
  send: EmailSender,
  settings: MessagingSettings,
  runtime: Runtime = getKernelRuntime(),
): Promise<"queued" | "off" | "duplicate"> {
  const outcome = await runtime.db.transaction(async (tx) => {
    const [template] = await tx
      .select({ id: templates.id, enabled: templates.enabled })
      .from(templates)
      .where(eq(templates.systemKey, key));
    if (!template?.enabled) return "off" as const;
    const inserted = await tx
      .insert(deliveries)
      .values({ id: newId(), templateId: template.id, userId, createdAt: runtime.now() })
      .onConflictDoNothing()
      .returning({ id: deliveries.id });
    return inserted.length > 0 ? ("queued" as const) : ("duplicate" as const);
  });
  if (outcome === "queued") await drain(null, send, settings, runtime);
  return outcome;
}

/** One pg-boss job: the outbox envelope the relay delivers. */
export interface MessagingJob {
  readonly data: unknown;
}

/** The slice of pg-boss that `registerMessagingJobs` uses. */
export interface MessagingJobScheduler {
  getQueue(name: string): Promise<unknown>;
  schedule(name: string, cron: string, data?: object, options?: { tz?: string }): Promise<void>;
  work(name: string, handler: (jobs: MessagingJob[]) => Promise<void>): Promise<unknown>;
}

/** The slice of pg-boss that `ensureMessagingQueues` uses. */
export interface MessagingQueueAdmin extends QueueAdmin {
  createQueue(
    name: string,
    options?: { retryLimit?: number; retryDelay?: number; deadLetter?: string },
  ): Promise<void>;
}

export const MESSAGING_QUEUES: readonly string[] = [
  MESSAGING_JOBS.dispatch.deadLetterQueue,
  MESSAGING_JOBS.dispatch.queue,
];

/** Creates the dispatch queues. DDL: the migrate entry runs it, never the worker. Idempotent. */
export async function ensureMessagingQueues(boss: MessagingQueueAdmin): Promise<void> {
  const { dispatch, retryLimit, retryDelaySeconds } = MESSAGING_JOBS;
  await boss.createQueue(dispatch.deadLetterQueue);
  await boss.createQueue(dispatch.queue, {
    retryLimit,
    retryDelay: retryDelaySeconds,
    deadLetter: dispatch.deadLetterQueue,
  });
}

function payloadOf<T>(
  job: MessagingJob,
  schema: { safeParse(v: unknown): { success: true; data: T } | { success: false } },
  runtime: Runtime,
  alarm: string,
): T | null {
  const envelope = job.data as Partial<OutboxEnvelope> | null;
  const parsed = schema.safeParse(envelope?.payload);
  if (!parsed.success) {
    runtime.logger.warn?.({ eventId: envelope?.eventId, alarm }, `${alarm}: a job was dropped`);
    return null;
  }
  return parsed.data;
}

/**
 * Verifies the queues exist, schedules the dispatch and registers the handlers: a campaign queued
 * now, a customer registered (the welcome mail), and the minute dispatch. Safe on every boot.
 */
export async function registerMessagingJobs(
  boss: MessagingJobScheduler,
  send: EmailSender,
  settings: MessagingSettings,
  runtime: Runtime = getKernelRuntime(),
): Promise<void> {
  const { dispatch, timezone } = MESSAGING_JOBS;
  await assertQueuesExist(boss, [
    ...MESSAGING_QUEUES,
    CampaignQueued.topic,
    CustomerRegistered.topic,
  ]);
  await boss.schedule(dispatch.queue, dispatch.cron, undefined, { tz: timezone });
  await boss.work(CampaignQueued.topic, async (jobs) => {
    for (const job of jobs) {
      const payload = payloadOf(
        job,
        CampaignQueued.schema,
        runtime,
        "messaging.campaign.payload_invalid",
      );
      if (payload) await runCampaign(payload.campaignId, send, settings, runtime);
    }
  });
  await boss.work(CustomerRegistered.topic, async (jobs) => {
    for (const job of jobs) {
      const payload = payloadOf(
        job,
        CustomerRegistered.schema,
        runtime,
        "messaging.welcome.payload_invalid",
      );
      if (!payload) continue;
      const outcome = await sendSystemMail("welcome", payload.userId, send, settings, runtime);
      runtime.logger.info?.({ outcome }, "messaging.welcome.handled");
    }
  });
  await boss.work(dispatch.queue, async () => runDispatch(send, settings, runtime));
  await boss.work(dispatch.deadLetterQueue, async () => {
    runtime.logger.warn?.(
      { alarm: "messaging.dispatch_failed" },
      "messaging.dispatch_failed: the e-mail dispatch failed after all retries",
    );
  });
}
