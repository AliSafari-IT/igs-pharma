import {
  type KernelRuntime,
  type OutboxEnvelope,
  type QueueAdmin,
  assertQueuesExist,
  getKernelRuntime,
  isDomainError,
} from "@igs/kernel";
import { RefundCompleted, listCompletedRefunds } from "@igs/module-orders";

import { TransmissionRequested } from "./events";
import { INVOICING_ACTOR, issueCreditNote } from "./issue";
import {
  type AccessPoint,
  TRANSMISSION_ACTOR,
  listOpenTransmissions,
  transmit,
} from "./transmissions";

/**
 * Background jobs of the invoicing module (igs-pharma#309): a completed refund
 * (`orders.refund.completed`) gives the order's invoice, if it has one, its credit note. Every night
 * the refunds of the last days are looked at again, so a lost job never leaves an invoice standing.
 *
 * A company's document (`invoicing.transmission.requested`, #311) goes over Peppol; every 15 minutes the
 * ones on their way are looked at again. Without a Peppol provider they wait.
 */
export const INVOICING_JOBS = {
  reconcileCreditNotes: {
    queue: "invoicing.credit_notes.reconcile",
    deadLetterQueue: "invoicing.credit_notes.reconcile.failed",
    cron: "23 5 * * *",
  },
  reconcileTransmissions: {
    queue: "invoicing.transmissions.reconcile",
    deadLetterQueue: "invoicing.transmissions.reconcile.failed",
    cron: "*/15 * * * *",
  },
  timezone: "Europe/Brussels",
  retryLimit: 2,
  retryDelaySeconds: 60,
  /** How far back the nightly run looks. */
  reconcileDays: 30,
  /** A document that changed this recently is left to its own job. */
  transmissionQuietMinutes: 10,
  transmissionBatch: 200,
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
  INVOICING_JOBS.reconcileTransmissions.deadLetterQueue,
  INVOICING_JOBS.reconcileTransmissions.queue,
];

/** Creates the queues: DDL, so the migrate entry runs it, never the worker. Idempotent. */
export async function ensureInvoicingQueues(boss: InvoicingQueueAdmin): Promise<void> {
  const { reconcileCreditNotes, reconcileTransmissions, retryLimit, retryDelaySeconds } =
    INVOICING_JOBS;
  for (const { queue, deadLetterQueue } of [reconcileCreditNotes, reconcileTransmissions]) {
    await boss.createQueue(deadLetterQueue);
    await boss.createQueue(queue, {
      retryLimit,
      retryDelay: retryDelaySeconds,
      deadLetter: deadLetterQueue,
    });
  }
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

/**
 * Sends a batch of companies' documents (`invoicing.transmission.requested`). A payload that does not
 * parse is logged (ids only) and dropped; a provider that gives no answer throws, for a retry.
 */
export async function handleTransmissionJobs(
  jobs: readonly InvoicingJob[],
  accessPoint: AccessPoint,
  runtime: KernelRuntime = getKernelRuntime(),
): Promise<void> {
  for (const job of jobs) {
    const envelope = job.data as Partial<OutboxEnvelope> | null;
    const payload = TransmissionRequested.schema.safeParse(envelope?.payload);
    if (!payload.success) {
      runtime.logger.warn?.(
        { eventId: envelope?.eventId, alarm: "invoicing.transmissions.payload_invalid" },
        "invoicing.transmissions.payload_invalid: a Peppol document could not be read and was dropped",
      );
      continue;
    }
    const { documentId } = payload.data;
    const status = await transmit(documentId, accessPoint);
    logTransmission(runtime, documentId, status);
  }
}

function logTransmission(runtime: KernelRuntime, documentId: string, status: string): void {
  if (status === "failed" || status === "not_reachable") {
    runtime.logger.warn?.(
      { alarm: "invoicing.transmissions.stopped", documentId, status },
      "invoicing.transmissions.stopped: a company did not get its document over Peppol; see Finance, Invoices",
    );
  } else runtime.logger.info?.({ documentId, status }, "invoicing.transmissions.handled");
}

/** One run over the documents on their way; a failing one never stops the rest. */
export async function runTransmissionReconciliation(
  accessPoint: AccessPoint | null,
  runtime: KernelRuntime = getKernelRuntime(),
): Promise<{ handled: number; failed: number }> {
  const { transmissionQuietMinutes, transmissionBatch } = INVOICING_JOBS;
  const open = await listOpenTransmissions(
    { quietMinutes: transmissionQuietMinutes, limit: transmissionBatch },
    TRANSMISSION_ACTOR,
  );
  if (!accessPoint) {
    if (open.length > 0) {
      runtime.logger.warn?.(
        { alarm: "invoicing.transmissions.not_configured", waiting: open.length },
        "invoicing.transmissions.not_configured: companies wait for their invoice; set PEPPOL_ACCESS_POINT",
      );
    }
    return { handled: 0, failed: 0 };
  }
  let handled = 0;
  let failed = 0;
  for (const documentId of open) {
    try {
      logTransmission(runtime, documentId, await transmit(documentId, accessPoint));
      handled++;
    } catch (error) {
      failed++;
      runtime.logger.warn?.(
        {
          alarm: "invoicing.transmissions.unavailable",
          documentId,
          code: isDomainError(error) ? error.code : "error",
        },
        "invoicing.transmissions.unavailable: the Peppol provider gave no answer; tried again later",
      );
    }
  }
  runtime.logger.info?.({ handled, failed }, "invoicing.transmissions.reconciled");
  return { handled, failed };
}

/** A run that failed all its retries: companies may be waiting for their invoice. */
export function reportTransmissionReconciliationFailed(
  runtime: KernelRuntime = getKernelRuntime(),
): void {
  runtime.logger.warn?.(
    { alarm: "invoicing.transmissions.reconcile_failed" },
    "invoicing.transmissions.reconcile_failed: the Peppol check failed after all retries",
  );
}

/**
 * Checks the queues, schedules the runs and registers the handlers. Safe on every boot. `accessPoint`:
 * the Peppol provider, `null` when none is set up (companies' documents then wait, with an alarm).
 */
export async function registerInvoicingJobs(
  boss: InvoicingJobScheduler,
  runtime: KernelRuntime = getKernelRuntime(),
  accessPoint: AccessPoint | null = null,
): Promise<void> {
  const { reconcileCreditNotes, reconcileTransmissions, timezone } = INVOICING_JOBS;
  await assertQueuesExist(boss, [
    ...INVOICING_QUEUES,
    RefundCompleted.topic,
    ...(accessPoint ? [TransmissionRequested.topic] : []),
  ]);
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
  await boss.schedule(reconcileTransmissions.queue, reconcileTransmissions.cron, undefined, {
    tz: timezone,
  });
  await boss.work(reconcileTransmissions.queue, async () => {
    await runTransmissionReconciliation(accessPoint, runtime);
  });
  await boss.work(reconcileTransmissions.deadLetterQueue, async () =>
    reportTransmissionReconciliationFailed(runtime),
  );
  if (accessPoint) {
    await boss.work(TransmissionRequested.topic, (jobs) =>
      handleTransmissionJobs(jobs, accessPoint, runtime),
    );
  }
}
