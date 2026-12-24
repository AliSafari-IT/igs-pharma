import { type PharmacyIdentity, isStandIn, normalizeBelgianVat } from "@igs/config";
import { newId } from "@igs/db/ids";
import { type Actor, type Ctx, command, conflict, invariant, validationFailed } from "@igs/kernel";
import {
  type InvoiceSource,
  assertOrderReadable,
  findCompletedRefund,
  loadInvoiceSource,
} from "@igs/module-orders";
import { loadPharmacyDetails } from "@igs/module-pharmacy";
import { PERMISSIONS } from "@igs/rbac";
import { brusselsLocal } from "@igs/time";
import { and, asc, eq, max, sql } from "drizzle-orm";
import { z } from "zod";

import { INVOICING_AUDIT } from "./audit";
import {
  BUYER_KINDS,
  type Buyer,
  type DocumentType,
  SELLER_COUNTRY,
  companyTotalsOf,
  formatDocumentReference,
  parseBuyer,
  peppolIdOf,
  vatTotalsOf,
} from "./domain";
import { TransmissionRequested } from "./events";
import { counters, documentLines, documents, transmissions, vatTotals } from "./schema";
import { renderUbl } from "./ubl";
import { loadDocument } from "./views";

/**
 * Issuing documents (igs-pharma#309): an invoice on request, for a paid order, to a consumer; and the
 * credit note once its refund is done. The number is taken from the counter row in the SAME transaction
 * as the document, so a failure leaves no gap, and whoever comes next waits for this one to commit.
 *
 * A company's document (#311) also gets its Peppol message here, in the same transaction: the exact XML
 * and an event. Sending it is the worker's job (`transmissions.ts`), never this command's (D-019).
 */

type DocumentRow = typeof documents.$inferInsert;
type NewLine = Omit<typeof documentLines.$inferInsert, "documentId" | "position">;

/** `2026-12-23` in Brussels. */
export function brusselsDay(at: Date): string {
  const { year, month, day } = brusselsLocal(at.getTime());
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

const issued = z.object({
  documentId: z.uuid(),
  reference: z.string(),
  /** `false` when the document existed already. */
  created: z.boolean(),
});
export type IssuedDocument = z.infer<typeof issued>;

/** Takes the next number, writes the document with its lines and VAT per rate, and audits it. */
async function writeDocument(
  ctx: Ctx,
  type: DocumentType,
  snapshot: Omit<
    DocumentRow,
    | "id"
    | "type"
    | "year"
    | "number"
    | "reference"
    | "issuedOn"
    | "lineCount"
    | "roundingCents"
    | "issuedByType"
    | "issuedById"
    | "createdAt"
  >,
  lines: readonly NewLine[],
): Promise<IssuedDocument> {
  const today = brusselsDay(ctx.now);
  const year = Number(today.slice(0, 4));
  const [counter] = await ctx.tx
    .insert(counters)
    .values({ type, year, lastNumber: 1 })
    .onConflictDoUpdate({
      target: [counters.type, counters.year],
      set: { lastNumber: sql`${counters.lastNumber} + 1` },
    })
    .returning({ lastNumber: counters.lastNumber });
  if (!counter) throw invariant("invoicing.number_not_taken");
  // around midnight a request that waited for the counter must not be dated before the one it waited for
  const [previous] = await ctx.tx
    .select({ day: max(documents.issuedOn) })
    .from(documents)
    .where(and(eq(documents.type, type), eq(documents.year, year)));
  const issuedOn = previous?.day && previous.day > today ? previous.day : today;
  // a company's VAT is counted per rate, a private person's is the VAT of the order (domain.ts)
  const amounts = snapshot.buyerVatNumber
    ? companyTotalsOf(lines)
    : { vatTotals: vatTotalsOf(lines), vatCents: snapshot.vatCents, roundingCents: 0 };
  const id = newId();
  const reference = formatDocumentReference(type, year, counter.lastNumber);
  await ctx.tx.insert(documents).values({
    ...snapshot,
    id,
    type,
    year,
    number: counter.lastNumber,
    reference,
    issuedOn,
    vatCents: amounts.vatCents,
    roundingCents: amounts.roundingCents,
    lineCount: lines.length,
    issuedByType: ctx.actor.type,
    issuedById: ctx.actor.id,
    createdAt: ctx.now,
  });
  await ctx.tx
    .insert(documentLines)
    .values(lines.map((line, index) => ({ ...line, documentId: id, position: index + 1 })));
  await ctx.tx
    .insert(vatTotals)
    .values(amounts.vatTotals.map((total) => ({ ...total, documentId: id })));
  if (snapshot.buyerVatNumber) {
    await ctx.tx.insert(transmissions).values({
      documentId: id,
      receiver: peppolIdOf(snapshot.buyerVatNumber),
      ubl: renderUbl(await loadDocument(ctx, id)),
      requestedAt: ctx.now,
      updatedAt: ctx.now,
    });
    await ctx.outbox.publish(TransmissionRequested, { documentId: id });
  }
  await ctx.audit.record({
    action: type === "invoice" ? INVOICING_AUDIT.invoiceIssued : INVOICING_AUDIT.creditNoteIssued,
    entityType: "order",
    entityId: snapshot.orderId,
    data: {
      documentId: id,
      reference,
      orderId: snapshot.orderId,
      totalCents: snapshot.totalCents,
      vatCents: amounts.vatCents,
      ...(type === "credit_note"
        ? { invoiceId: snapshot.invoiceId ?? null, refundId: snapshot.refundId ?? null }
        : {}),
    },
  });
  return { documentId: id, reference, created: true };
}

/**
 * The seller as printed, or `invoicing.seller_not_ready`: while the owner has not saved the pharmacy's
 * real legal name, address and VAT number and confirmed them, there is no lawful invoice to make.
 */
export function sellerOf(identity: PharmacyIdentity) {
  const seller = {
    sellerName: identity.legalName,
    sellerTradeName: identity.name,
    sellerStreet: identity.address.street,
    sellerPostalCode: identity.address.postalCode,
    sellerCity: identity.address.city,
    sellerVatNumber: normalizeBelgianVat(identity.vatNumber) ?? "",
    sellerEmail: identity.email,
    sellerPhone: identity.phone,
  };
  if (
    identity.isPlaceholder ||
    Object.values(seller).some((value) => value.trim() === "" || isStandIn(value))
  ) {
    throw conflict("invoicing.seller_not_ready");
  }
  return { ...seller, sellerCountry: SELLER_COUNTRY };
}

function linesOf(source: InvoiceSource): NewLine[] {
  const lines: NewLine[] = source.lines.map((line) => ({ kind: "product", ...line }));
  if (source.delivery) {
    lines.push({
      kind: "delivery",
      name: "",
      cnk: null,
      quantity: 1,
      vatRateBp: source.delivery.vatRateBp,
      unitPriceCents: source.delivery.feeCents,
      lineTotalCents: source.delivery.feeCents,
      vatCents: source.delivery.vatCents,
    });
  }
  return lines;
}

/** The order's invoice, made now or before. Locks the order, so asking twice at once makes one. */
async function issueInvoiceFor(ctx: Ctx, orderId: string, buyer: Buyer): Promise<IssuedDocument> {
  const source = await loadInvoiceSource(ctx, orderId, { lock: true });
  const [existing] = await ctx.tx
    .select({ documentId: documents.id, reference: documents.reference })
    .from(documents)
    .where(and(eq(documents.orderId, orderId), eq(documents.type, "invoice")));
  if (existing) return { ...existing, created: false };
  if (source.refusal || !source.paidAt) {
    throw conflict(`invoicing.order_${source.refusal ?? "not_paid"}`);
  }
  const { identity } = await loadPharmacyDetails(ctx.tx);
  return writeDocument(
    ctx,
    "invoice",
    {
      orderId,
      orderReference: source.reference,
      locale: source.locale,
      paidOn: brusselsDay(source.paidAt),
      totalCents: source.totalCents,
      vatCents: source.vatCents,
      ...sellerOf(identity),
      buyerName: buyer.name,
      buyerStreet: buyer.street,
      buyerPostalCode: buyer.postalCode,
      buyerCity: buyer.city,
      buyerCountry: buyer.country,
      buyerVatNumber: buyer.vatNumber,
    },
    linesOf(source),
  );
}

const buyerInput = z.object({
  /** A company's invoice goes over Peppol; the apps offer it only while it is switched on (#311). */
  kind: z.enum(BUYER_KINDS).default("private"),
  name: z.string().max(1000),
  street: z.string().max(1000),
  postalCode: z.string().max(100),
  city: z.string().max(1000),
  country: z.string().max(10),
  vatNumber: z.string().max(100).default(""),
});

function buyerOf(input: z.output<typeof buyerInput>): Buyer {
  const parsed = parseBuyer(input);
  if (!parsed.ok) {
    throw validationFailed(
      "invoicing.buyer_invalid",
      parsed.issues.map((issue) => ({ path: `buyer.${issue.field}`, code: issue.code })),
    );
  }
  return parsed.buyer;
}

/**
 * "Ask for an invoice" on the order page. Public like the order page itself: whoever may open the order
 * (its customer, the guest's cart cookie, its status link) may ask for its invoice.
 */
export const requestInvoice = command({
  name: "invoicing.invoice.request",
  input: z.object({
    orderId: z.uuid(),
    cartToken: z.string().max(64).optional(),
    statusToken: z.string().max(64).optional(),
    buyer: buyerInput,
  }),
  output: issued,
  permission: "public",
  // asking again returns the invoice there is and changes nothing: only an issued one is audited
  audit: "none",
  async handler({ input, ctx }) {
    await assertOrderReadable(ctx, input);
    return issueInvoiceFor(ctx, input.orderId, buyerOf(input.buyer));
  },
});

/** Staff issue the invoice of a customer who asks by phone or at the counter. */
export const issueInvoice = command({
  name: "invoicing.invoice.issue",
  input: z.object({ orderId: z.uuid(), buyer: buyerInput }),
  output: issued,
  permission: PERMISSIONS.invoicing.issue,
  audit: "none",
  async handler({ input, ctx }) {
    return issueInvoiceFor(ctx, input.orderId, buyerOf(input.buyer));
  },
});

/** The worker, after a refund: the same system role that records what the payment provider says. */
export const INVOICING_ACTOR: Actor = {
  type: "system",
  id: "invoicing-credit-notes",
  roles: ["system_payments"],
};

/**
 * The credit note of a completed refund: the whole invoice, given back. `null` when there is nothing
 * to credit (the refund is not done, or the order never had an invoice). One per invoice, whoever and
 * however often it is asked.
 */
export const issueCreditNote = command({
  name: "invoicing.credit_note.issue",
  input: z.object({ refundId: z.uuid() }),
  output: issued.nullable(),
  permission: PERMISSIONS.invoicing.creditNoteIssue,
  audit: "none",
  async handler({ input, ctx }) {
    const refund = await findCompletedRefund(ctx, input.refundId);
    if (!refund) return null;
    // the order's lock: an invoice being issued for it commits first, and two jobs take turns
    await loadInvoiceSource(ctx, refund.orderId, { lock: true });
    const [invoice] = await ctx.tx
      .select()
      .from(documents)
      .where(and(eq(documents.orderId, refund.orderId), eq(documents.type, "invoice")));
    if (!invoice) return null;
    const [existing] = await ctx.tx
      .select({ documentId: documents.id, reference: documents.reference })
      .from(documents)
      .where(eq(documents.invoiceId, invoice.id));
    if (existing) return { ...existing, created: false };
    const lines = await ctx.tx
      .select()
      .from(documentLines)
      .where(eq(documentLines.documentId, invoice.id))
      .orderBy(asc(documentLines.position));
    const {
      id,
      type: _type,
      year: _year,
      number: _number,
      reference: _reference,
      issuedOn: _issuedOn,
      lineCount: _lineCount,
      roundingCents: _roundingCents,
      issuedByType: _issuedByType,
      issuedById: _issuedById,
      createdAt: _createdAt,
      ...snapshot
    } = invoice;
    return writeDocument(
      ctx,
      "credit_note",
      { ...snapshot, invoiceId: id, refundId: refund.refundId },
      lines.map(({ documentId: _documentId, position: _position, ...line }) => line),
    );
  },
});
