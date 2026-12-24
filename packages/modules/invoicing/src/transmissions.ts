import { type Actor, type Ctx, command, conflict, notFound, query } from "@igs/kernel";
import { PERMISSIONS } from "@igs/rbac";
import { and, asc, eq, inArray, isNull, lt, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";

import { INVOICING_AUDIT } from "./audit";
import { type DocumentType, RETRYABLE_STATUSES, type TransmissionStatus } from "./domain";
import { TransmissionRequested } from "./events";
import { documents, transmissions } from "./schema";

/**
 * Sending companies' documents over Peppol (igs-pharma#311). `transmit` talks to the Access Point
 * OUTSIDE any transaction (D-019) and records each step with a command of its own, so it can stop
 * anywhere and run again: the provider gets the same key for the same round and never sends twice.
 */

/** What this module needs of a Peppol provider; `@igs/peppol` has the implementations. */
export interface AccessPoint {
  /** Whether a company (`0208:0123456789`) can receive invoices on Peppol. */
  lookup(peppolId: string): Promise<boolean>;
  /**
   * Hands a message over. The same `key` again must return the message already made and send nothing.
   * A definite refusal throws an error with a `refusal` code; anything else thrown means "try later".
   */
  send(message: {
    readonly key: string;
    readonly receiver: string;
    readonly type: DocumentType;
    readonly ubl: string;
  }): Promise<{ readonly id: string }>;
  /** What became of a message handed over. */
  status(
    id: string,
  ): Promise<
    | { readonly status: "sent" | "delivered" }
    | { readonly status: "failed"; readonly refusal: string }
  >;
}

/** The worker: the same system role that issues the credit notes. */
export const TRANSMISSION_ACTOR: Actor = {
  type: "system",
  id: "invoicing-peppol",
  roles: ["system_payments"],
};

/** A provider's code as we store it: short and plain, so it never carries its text or a name. */
const codeOf = (refusal: string): string =>
  refusal
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60) || "refused";

const refusalOf = (error: unknown): string | null => {
  const refusal = (error as { refusal?: unknown } | null)?.refusal;
  return typeof refusal === "string" ? codeOf(refusal) : null;
};

export interface TransmissionToSend {
  readonly documentId: string;
  readonly type: DocumentType;
  readonly status: TransmissionStatus;
  readonly round: number;
  readonly receiver: string;
  readonly ubl: string;
  readonly providerId: string | null;
  /** A credit note waits until the company has the invoice it corrects. */
  readonly held: boolean;
}

const SENT: readonly string[] = ["sent", "delivered"];

export const getTransmission = query({
  name: "invoicing.transmission.get",
  input: z.object({ documentId: z.uuid() }),
  permission: PERMISSIONS.invoicing.transmissionManage,
  async handler({ input, ctx }): Promise<TransmissionToSend> {
    const invoice = alias(transmissions, "invoice_transmission");
    const [row] = await ctx.tx
      .select({
        documentId: transmissions.documentId,
        type: documents.type,
        status: transmissions.status,
        round: transmissions.round,
        receiver: transmissions.receiver,
        ubl: transmissions.ubl,
        providerId: transmissions.providerId,
        invoiceStatus: invoice.status,
      })
      .from(transmissions)
      .innerJoin(documents, eq(documents.id, transmissions.documentId))
      .leftJoin(invoice, eq(invoice.documentId, documents.invoiceId))
      .where(eq(transmissions.documentId, input.documentId));
    if (!row) throw notFound("invoicing.transmission_not_found");
    const { invoiceStatus, ...rest } = row;
    return {
      ...rest,
      type: row.type as DocumentType,
      status: row.status as TransmissionStatus,
      held: row.type === "credit_note" && !SENT.includes(invoiceStatus ?? ""),
    };
  },
});

/** The transmission, locked, with what its audit entry names. */
async function lockTransmission(ctx: Ctx, documentId: string) {
  const [row] = await ctx.tx
    .select()
    .from(transmissions)
    .where(eq(transmissions.documentId, documentId))
    .for("update");
  // read apart: the document itself is final, and the runtime may not lock it
  const [document] = await ctx.tx
    .select({ reference: documents.reference, orderId: documents.orderId })
    .from(documents)
    .where(eq(documents.id, documentId));
  if (!row || !document) throw notFound("invoicing.transmission_not_found");
  return { row, document };
}

const outcome = z.discriminatedUnion("status", [
  z.object({ status: z.literal("sent"), providerId: z.string().min(1).max(200) }),
  z.object({ status: z.literal("delivered") }),
  z.object({ status: z.literal("failed"), errorCode: z.string().max(60) }),
  z.object({ status: z.literal("not_reachable") }),
  /** The provider gave no answer: nothing changes but the count of attempts. */
  z.object({ status: z.literal("unavailable") }),
]);
export type TransmissionOutcome = z.infer<typeof outcome>;

/** From which status each outcome may follow; anything else arrived late and is ignored. */
const FOLLOWS: Readonly<Record<TransmissionOutcome["status"], readonly string[]>> = {
  sent: ["waiting"],
  not_reachable: ["waiting"],
  delivered: ["sent"],
  failed: ["waiting", "sent"],
  unavailable: ["waiting", "sent"],
};

export const recordTransmission = command({
  name: "invoicing.transmission.record",
  input: z.object({ documentId: z.uuid(), round: z.number().int().positive(), outcome }),
  output: z.object({ status: z.string(), changed: z.boolean() }),
  permission: PERMISSIONS.invoicing.transmissionManage,
  // an answer that arrives late or twice changes nothing: only a new status is audited
  audit: "none",
  async handler({ input, ctx }) {
    const { row, document } = await lockTransmission(ctx, input.documentId);
    const next = input.outcome;
    if (row.round !== input.round || !FOLLOWS[next.status].includes(row.status)) {
      return { status: row.status, changed: false };
    }
    const where = eq(transmissions.documentId, input.documentId);
    if (next.status === "unavailable") {
      await ctx.tx
        .update(transmissions)
        .set({ attempts: row.attempts + 1, errorCode: "unavailable", updatedAt: ctx.now })
        .where(where);
      return { status: row.status, changed: false };
    }
    const errorCode = next.status === "failed" ? next.errorCode : null;
    await ctx.tx
      .update(transmissions)
      .set({
        status: next.status,
        errorCode,
        updatedAt: ctx.now,
        ...(next.status === "sent" ? { providerId: next.providerId } : {}),
      })
      .where(where);
    await ctx.audit.record({
      action: INVOICING_AUDIT.transmissionUpdated,
      entityType: "order",
      entityId: document.orderId,
      data: {
        ...document,
        documentId: input.documentId,
        round: row.round,
        status: next.status,
        errorCode,
      },
    });
    return { status: next.status, changed: true };
  },
});

/** Staff send a stopped document again: a new round, so the provider takes it as a new message. */
export const retryTransmission = command({
  name: "invoicing.transmission.retry",
  input: z.object({ documentId: z.uuid() }),
  output: z.object({ round: z.number().int() }),
  permission: PERMISSIONS.invoicing.issue,
  async handler({ input, ctx }) {
    const { row, document } = await lockTransmission(ctx, input.documentId);
    if (!RETRYABLE_STATUSES.some((status) => status === row.status)) {
      throw conflict("invoicing.transmission_not_stopped");
    }
    const round = row.round + 1;
    await ctx.tx
      .update(transmissions)
      .set({
        status: "waiting",
        round,
        attempts: 0,
        providerId: null,
        errorCode: null,
        requestedAt: ctx.now,
        updatedAt: ctx.now,
      })
      .where(eq(transmissions.documentId, input.documentId));
    await ctx.audit.record({
      action: INVOICING_AUDIT.transmissionRetried,
      entityType: "order",
      entityId: document.orderId,
      data: { ...document, documentId: input.documentId, round },
    });
    await ctx.outbox.publish(TransmissionRequested, { documentId: input.documentId });
    return { round };
  },
});

/**
 * The documents to look at again, the one left alone longest first: still to be sent, or sent and not
 * yet delivered. A credit note whose invoice has not gone out yet is not among them.
 */
export const listOpenTransmissions = query({
  name: "invoicing.transmission.list_open",
  input: z.object({
    quietMinutes: z.number().int().min(0).max(1440),
    limit: z.number().int().min(1).max(500),
  }),
  permission: PERMISSIONS.invoicing.transmissionManage,
  async handler({ input, ctx }): Promise<string[]> {
    const invoice = alias(transmissions, "invoice_transmission");
    const rows = await ctx.tx
      .select({ documentId: transmissions.documentId })
      .from(transmissions)
      .innerJoin(documents, eq(documents.id, transmissions.documentId))
      .leftJoin(invoice, eq(invoice.documentId, documents.invoiceId))
      .where(
        and(
          inArray(transmissions.status, ["waiting", "sent"]),
          lt(transmissions.updatedAt, new Date(ctx.now.getTime() - input.quietMinutes * 60_000)),
          or(isNull(documents.invoiceId), inArray(invoice.status, [...SENT])),
        ),
      )
      .orderBy(asc(transmissions.updatedAt), asc(transmissions.documentId))
      .limit(input.limit);
    return rows.map((row) => row.documentId);
  },
});

/**
 * Brings one document as far as the provider lets it: looks the company up, hands the message over,
 * reads whether it arrived. Safe to run any number of times. Throws when the provider gives no answer
 * (counted), so the job is tried again.
 */
export async function transmit(
  documentId: string,
  accessPoint: AccessPoint,
  actor: Actor = TRANSMISSION_ACTOR,
): Promise<TransmissionStatus> {
  let transmission = await getTransmission({ documentId }, actor);
  const { round } = transmission;
  const record = async (next: TransmissionOutcome) => {
    await recordTransmission({ documentId, round, outcome: next }, actor);
    transmission = await getTransmission({ documentId }, actor);
  };
  try {
    if (transmission.status === "waiting" && !transmission.held) {
      if (!(await accessPoint.lookup(transmission.receiver))) {
        await record({ status: "not_reachable" });
      } else {
        const { id } = await accessPoint.send({
          // the same message has the same key, whoever asks: the company never gets it twice
          key: round === 1 ? documentId : `${documentId}-${round}`,
          receiver: transmission.receiver,
          type: transmission.type,
          ubl: transmission.ubl,
        });
        await record({ status: "sent", providerId: id });
      }
    }
    if (transmission.status === "sent" && transmission.round === round && transmission.providerId) {
      const answer = await accessPoint.status(transmission.providerId);
      if (answer.status === "delivered") await record({ status: "delivered" });
      else if (answer.status === "failed") {
        await record({ status: "failed", errorCode: codeOf(answer.refusal) });
      }
    }
  } catch (error) {
    const refusal = refusalOf(error);
    if (refusal === null) {
      await record({ status: "unavailable" });
      throw error;
    }
    await record({ status: "failed", errorCode: refusal });
  }
  return transmission.status;
}
