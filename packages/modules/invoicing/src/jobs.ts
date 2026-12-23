import {
  type KernelRuntime,
  type OutboxEnvelope,
  type QueueAdmin,
  assertQueuesExist,
  getKernelRuntime,
  isDomainError,
} from "@igs/kernel";
import { RefundCompleted, listCompletedRefunds } from "@igs/module-orders";

import { INVOICING_ACTOR, issueCreditNote } from "./issue";

/**
 * Background jobs of the invoicing module (igs-pharma#309): a completed refund
 * (`orders.refund.completed`) gives the order's invoice, if it has one, its credit note. Every night
 * the refunds of the last days are looked at again, so a lost job never leaves an invoice standing.
 */
export const INVOICING_JOBS = {
  reconcileCreditNotes: {
    queue: "invoicing.credit_notes.reconcile",
    deadLetterQueue: "invoicing.credit_notes.reconcile.failed",
    cron: "23 5 * * *",
  },
  timezone: "Europe/Brussels",
  retryLimit: 2,
  retryDelaySeconds: 60,
  /** How far back the nightly run looks. */
  reconcileDays: 30,
} as const;

/** One pg-boss job: the outbox envelope the relay delivers. */
export interface InvoicingJob {
  readonly data: unknown;
}

/** The slice of pg-boss that `registerInvoicingJobs` uses (structural: no pg-boss import). */
export interface InvoicingJobScheduler {
  getQueue(name: string): Promise<unknown>;
  schedule(name: string, cron: string, data?: object, options?: { tz?: string }): Promise<void>;
  work(name: string, handler: (jobs: InvoicingJob[]) => Promise<void>): Promise<unknown>;
}

export interface InvoicingQueueAdmin extends QueueAdmin {
  createQueue(
    name: string,
    options?: { retryLimit?: number; retryDelay?: number; deadLetter?: string },
  ): Promise<void>;
}

/** Dead-letter queue first (a queue's `deadLetter` must exist). */
export const INVOICING_QUEUES: readonly string[] = [
  INVOICING_JOBS.reconcileCreditNotes.deadLetterQueue,
  INVOICING_JOBS.reconcileCreditNotes.queue,
];

/** Creates the queues: DDL, so the migrate entry runs it, never the worker. Idempotent. */
export async function ensureInvoicingQueues(boss: InvoicingQueueAdmin): Promise<void> {
  const { reconcileCreditNotes, retryLimit, retryDelaySeconds } = INVOICING_JOBS;
  await boss.createQueue(reconcileCreditNotes.deadLetterQueue);
  await boss.createQueue(reconcileCreditNotes.queue, {
    retryLimit,
    retryDelay: retryDelaySeconds,
    deadLetter: reconcileCreditNotes.deadLetterQueue,
  });
}

/**
 * Handles a batch of completed refunds. A payload that does not parse can never succeed, so it is
 * logged (ids only) and dropped; any other failure is thrown for a retry.
 */
export async function handleRefundCompletedJobs(
  jobs: readonly InvoicingJob[],
  runtime: KernelRuntime = getKernelRuntime(),
): Promise<void> {
  for (const job of jobs) {
    const envelope = job.data as Partial<OutboxEnvelope> | null;
    const payload = RefundCompleted.schema.safeParse(envelope?.payload);
    if (!payload.success) {
      runtime.logger.warn?.(
        { eventId: envelope?.eventId, alarm: "invoicing.credit_notes.payload_invalid" },
        "invoicing.credit_notes.payload_invalid: a completed refund could not be read and was dropped",
      );
      continue;
    }
    const { refundId } = payload.data;
    const note = await issueCreditNote({ refundId }, INVOICING_ACTOR);
    runtime.logger.info?.(
      {
        eventId: envelope?.eventId,
        refundId,
        documentId: note?.documentId ?? null,
        created: note?.created ?? false,
      },
      "invoicing.credit_notes.handled",
    );
  }
}

/** One nightly run over the refunds of the last `reconcileDays`; a failing one never stops the rest. */
export async function runCreditNoteReconciliation(
  runtime: KernelRuntime = getKernelRuntime(),
): Promise<{ created: number; failed: number }> {
  const since = new Date(runtime.now().getTime() - INVOICING_JOBS.reconcileDays * 86_400_000);
  const refunds = await runtime.db.transaction(async (tx) => listCompletedRefunds({ tx }, since));
  let created = 0;
  let failed = 0;
  for (const { refundId } of refunds) {
    try {
      const note = await issueCreditNote({ refundId }, INVOICING_ACTOR);
      if (note?.created) created++;
    } catch (error) {
      failed++;
      runtime.logger.warn?.(
        {
          alarm: "invoicing.credit_notes.issue_failed",
          refundId,
          code: isDomainError(error) ? error.code : "error",
        },
        "invoicing.credit_notes.issue_failed: a refunded invoice has no credit note yet",
      );
    }
  }
  runtime.logger.info?.({ created, failed }, "invoicing.credit_notes.reconciled");
  return { created, failed };
}

/** A run that failed all its retries: a refunded invoice may be missing its credit note. */
export function reportCreditNoteReconciliationFailed(
  runtime: KernelRuntime = getKernelRuntime(),
): void {
  runtime.logger.warn?.(
    { alarm: "invoicing.credit_notes.reconcile_failed" },
    "invoicing.credit_notes.reconcile_failed: the credit note check failed after all retries",
  );
}

/** Checks the queues, schedules the nightly run and registers the handlers. Safe on every boot. */
export async function registerInvoicingJobs(
  boss: InvoicingJobScheduler,
  runtime: KernelRuntime = getKernelRuntime(),
): Promise<void> {
  const { reconcileCreditNotes, timezone } = INVOICING_JOBS;
  await assertQueuesExist(boss, [...INVOICING_QUEUES, RefundCompleted.topic]);
  await boss.schedule(reconcileCreditNotes.queue, reconcileCreditNotes.cron, undefined, {
    tz: timezone,
  });
  await boss.work(RefundCompleted.topic, (jobs) => handleRefundCompletedJobs(jobs, runtime));
  await boss.work(reconcileCreditNotes.queue, async () => {
    await runCreditNoteReconciliation(runtime);
  });
  await boss.work(reconcileCreditNotes.deadLetterQueue, async () =>
    reportCreditNoteReconciliationFailed(runtime),
  );
}
