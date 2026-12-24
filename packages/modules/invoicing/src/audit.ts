import { z } from "zod";

/** Audit actions recorded by the invoicing commands (`<domain>.<noun>.<verb>`). */
export const INVOICING_AUDIT = {
  invoiceIssued: "invoicing.invoice.issued",
  creditNoteIssued: "invoicing.credit_note.issued",
  /** What Peppol said of a company's document: sent, delivered, refused or not reachable (#311). */
  transmissionUpdated: "invoicing.transmission.updated",
  /** Staff send a stopped document again. */
  transmissionRetried: "invoicing.transmission.retried",
} as const;

// ids, the document's number and the amounts only: never the buyer or what was bought (D-028)
const base = {
  documentId: z.string(),
  reference: z.string(),
  orderId: z.string(),
  totalCents: z.number().int(),
  vatCents: z.number().int(),
};

/** The signature of `registerAuditAction` from `@igs/module-audit`. */
export type RegisterAuditAction = (action: string, data: z.ZodObject<z.ZodRawShape>) => void;

/** Registers the invoicing audit actions; each composition root calls it once, before `configureKernel`. */
export function registerAuditActions(register: RegisterAuditAction): void {
  register(INVOICING_AUDIT.invoiceIssued, z.object(base));
  register(
    INVOICING_AUDIT.creditNoteIssued,
    z.object({ ...base, invoiceId: z.string(), refundId: z.string() }),
  );
  const transmission = {
    documentId: z.string(),
    reference: z.string(),
    orderId: z.string(),
    round: z.number().int(),
  };
  register(
    INVOICING_AUDIT.transmissionUpdated,
    z.object({ ...transmission, status: z.string(), errorCode: z.string().nullable() }),
  );
  register(INVOICING_AUDIT.transmissionRetried, z.object(transmission));
}
