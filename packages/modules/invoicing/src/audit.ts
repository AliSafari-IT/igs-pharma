import { z } from "zod";

/** Audit actions recorded by the invoicing commands (`<domain>.<noun>.<verb>`). */
export const INVOICING_AUDIT = {
  invoiceIssued: "invoicing.invoice.issued",
  creditNoteIssued: "invoicing.credit_note.issued",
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
}
