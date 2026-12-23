import { type QueryCtx, notFound, query } from "@igs/kernel";
import { type InvoiceRefusal, assertOrderReadable, loadInvoiceSource } from "@igs/module-orders";
import { PERMISSIONS } from "@igs/rbac";
import { and, asc, count, desc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";

import { DOCUMENT_TYPES, type DocumentType, type InvoiceLocale, type LineKind } from "./domain";
import { documentLines, documents, vatTotals } from "./schema";

/** Reads of issued documents (igs-pharma#309). */

export interface DocumentSummary {
  readonly documentId: string;
  readonly type: DocumentType;
  readonly reference: string;
  /** `2026-12-23`, Brussels. */
  readonly issuedOn: string;
  readonly totalCents: number;
}

export interface InvoiceDocument extends DocumentSummary {
  readonly orderId: string;
  readonly orderReference: string;
  /** The invoice a credit note corrects. */
  readonly invoice: { readonly reference: string; readonly issuedOn: string } | null;
  readonly locale: InvoiceLocale;
  readonly paidOn: string;
  readonly vatCents: number;
  readonly seller: {
    readonly name: string;
    readonly tradeName: string;
    readonly street: string;
    readonly postalCode: string;
    readonly city: string;
    readonly country: string;
    readonly vatNumber: string;
    readonly email: string;
    readonly phone: string;
  };
  readonly buyer: {
    readonly name: string;
    readonly street: string;
    readonly postalCode: string;
    readonly city: string;
    readonly country: string;
  };
  readonly lines: readonly {
    readonly kind: LineKind;
    readonly name: string;
    readonly cnk: string | null;
    readonly quantity: number;
    readonly vatRateBp: number;
    readonly unitPriceCents: number;
    readonly lineTotalCents: number;
    readonly vatCents: number;
  }[];
  readonly vatTotals: readonly {
    readonly vatRateBp: number;
    readonly baseCents: number;
    readonly vatCents: number;
  }[];
}

async function documentsOfOrder(ctx: QueryCtx, orderId: string): Promise<DocumentSummary[]> {
  const rows = await ctx.tx
    .select({
      documentId: documents.id,
      type: documents.type,
      reference: documents.reference,
      issuedOn: documents.issuedOn,
      totalCents: documents.totalCents,
    })
    .from(documents)
    .where(eq(documents.orderId, orderId))
    // the invoice first, then its credit note
    .orderBy(asc(documents.createdAt), asc(documents.id));
  return rows.map((row) => ({ ...row, type: row.type as DocumentType }));
}

async function loadDocument(
  ctx: QueryCtx,
  documentId: string,
  orderId?: string,
): Promise<InvoiceDocument> {
  const [row] = await ctx.tx
    .select()
    .from(documents)
    .where(and(eq(documents.id, documentId), orderId ? eq(documents.orderId, orderId) : undefined));
  if (!row) throw notFound("invoicing.document_not_found");
  const [invoice] = row.invoiceId
    ? await ctx.tx
        .select({ reference: documents.reference, issuedOn: documents.issuedOn })
        .from(documents)
        .where(eq(documents.id, row.invoiceId))
    : [];
  const lines = await ctx.tx
    .select()
    .from(documentLines)
    .where(eq(documentLines.documentId, row.id))
    .orderBy(asc(documentLines.position));
  const totals = await ctx.tx
    .select({
      vatRateBp: vatTotals.vatRateBp,
      baseCents: vatTotals.baseCents,
      vatCents: vatTotals.vatCents,
    })
    .from(vatTotals)
    .where(eq(vatTotals.documentId, row.id))
    .orderBy(asc(vatTotals.vatRateBp));
  return {
    documentId: row.id,
    type: row.type as DocumentType,
    reference: row.reference,
    issuedOn: row.issuedOn,
    totalCents: row.totalCents,
    orderId: row.orderId,
    orderReference: row.orderReference,
    invoice: invoice ?? null,
    locale: row.locale as InvoiceLocale,
    paidOn: row.paidOn,
    vatCents: row.vatCents,
    seller: {
      name: row.sellerName,
      tradeName: row.sellerTradeName,
      street: row.sellerStreet,
      postalCode: row.sellerPostalCode,
      city: row.sellerCity,
      country: row.sellerCountry,
      vatNumber: row.sellerVatNumber,
      email: row.sellerEmail,
      phone: row.sellerPhone,
    },
    buyer: {
      name: row.buyerName,
      street: row.buyerStreet,
      postalCode: row.buyerPostalCode,
      city: row.buyerCity,
      country: row.buyerCountry,
    },
    lines: lines.map((line) => ({
      kind: line.kind as LineKind,
      name: line.name,
      cnk: line.cnk,
      quantity: line.quantity,
      vatRateBp: line.vatRateBp,
      unitPriceCents: line.unitPriceCents,
      lineTotalCents: line.lineTotalCents,
      vatCents: line.vatCents,
    })),
    vatTotals: totals,
  };
}

export interface OrderInvoicing {
  /** Issued documents, the invoice first. */
  readonly documents: readonly DocumentSummary[];
  /** Whether an invoice can be asked for now: none yet, and nothing against it. */
  readonly canRequest: boolean;
  readonly refusal: InvoiceRefusal | null;
}

async function orderInvoicing(ctx: QueryCtx, orderId: string): Promise<OrderInvoicing> {
  const issued = await documentsOfOrder(ctx, orderId);
  const { refusal } = await loadInvoiceSource(ctx, orderId, { lock: false });
  return { documents: issued, canRequest: issued.length === 0 && refusal === null, refusal };
}

const access = {
  orderId: z.uuid(),
  cartToken: z.string().max(64).optional(),
  statusToken: z.string().max(64).optional(),
};

/** What the order page says about invoices, for whoever may open the order. */
export const getOrderInvoicing = query({
  name: "invoicing.order.get",
  input: z.object(access),
  permission: "public",
  async handler({ input, ctx }): Promise<OrderInvoicing> {
    await assertOrderReadable(ctx, input);
    return orderInvoicing(ctx, input.orderId);
  },
});

/** One document of an order, for whoever may open that order; anything else is "not found". */
export const getOrderDocument = query({
  name: "invoicing.document.get",
  input: z.object({ ...access, documentId: z.uuid() }),
  permission: "public",
  async handler({ input, ctx }): Promise<InvoiceDocument> {
    await assertOrderReadable(ctx, input);
    return loadDocument(ctx, input.documentId, input.orderId);
  },
});

/** The same, for the back-office. */
export const getOrderInvoicingForStaff = query({
  name: "invoicing.order.get_staff",
  input: z.object({ orderId: z.uuid() }),
  permission: PERMISSIONS.invoicing.read,
  async handler({ input, ctx }): Promise<OrderInvoicing> {
    return orderInvoicing(ctx, input.orderId);
  },
});

export const getDocumentForStaff = query({
  name: "invoicing.document.get_staff",
  input: z.object({ documentId: z.uuid() }),
  permission: PERMISSIONS.invoicing.read,
  async handler({ input, ctx }): Promise<InvoiceDocument> {
    return loadDocument(ctx, input.documentId);
  },
});

export interface DocumentListItem extends DocumentSummary {
  readonly buyerName: string;
  readonly orderId: string;
  readonly orderReference: string;
  /** The invoice a credit note corrects, by its number. */
  readonly invoiceReference: string | null;
}

export interface DocumentPage {
  readonly items: readonly DocumentListItem[];
  readonly total: number;
  readonly page: number;
}

/** Finance → Invoices: the newest first, optionally one type, or by number, order or buyer. */
export const listDocuments = query({
  name: "invoicing.document.list",
  input: z.object({
    type: z.enum(DOCUMENT_TYPES).optional(),
    search: z.string().trim().max(120).optional(),
    page: z.number().int().min(1).max(10_000).default(1),
    pageSize: z.number().int().min(1).max(100).default(25),
  }),
  permission: PERMISSIONS.invoicing.read,
  async handler({ input, ctx }): Promise<DocumentPage> {
    const invoice = alias(documents, "invoice");
    const pattern = input.search ? `%${input.search.replace(/[\\%_]/g, "\\$&")}%` : null;
    const where = and(
      input.type ? eq(documents.type, input.type) : undefined,
      pattern
        ? sql`(${documents.reference} ILIKE ${pattern} OR ${documents.orderReference} ILIKE ${pattern} OR ${documents.buyerName} ILIKE ${pattern})`
        : undefined,
    );
    const rows = await ctx.tx
      .select({
        documentId: documents.id,
        type: documents.type,
        reference: documents.reference,
        issuedOn: documents.issuedOn,
        totalCents: documents.totalCents,
        buyerName: documents.buyerName,
        orderId: documents.orderId,
        orderReference: documents.orderReference,
        invoiceReference: invoice.reference,
      })
      .from(documents)
      .leftJoin(invoice, eq(invoice.id, documents.invoiceId))
      .where(where)
      .orderBy(desc(documents.createdAt), desc(documents.id))
      .limit(input.pageSize)
      .offset((input.page - 1) * input.pageSize);
    const [counted] = await ctx.tx.select({ n: count() }).from(documents).where(where);
    return {
      items: rows.map((row) => ({ ...row, type: row.type as DocumentType })),
      total: counted?.n ?? 0,
      page: input.page,
    };
  },
});
