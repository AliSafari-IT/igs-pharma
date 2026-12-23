import { type Ctx, type QueryCtx, invariant, notFound } from "@igs/kernel";
import { and, asc, desc, eq, gte, inArray, ne } from "drizzle-orm";

import {
  DELIVERY_VAT_RATE_BP,
  type DeliveryMethod,
  deliveryVatCents as vatOnDelivery,
} from "./delivery-domain";
import { ACTIVE_REFUND_STATUSES, type OrderLocale, type OrderStatus } from "./domain";
import { orderEvents, orderLines, ordersTable, payments, refunds } from "./schema";
import { type OrderAccess, requireReadableOrder } from "./views";

/**
 * What the invoicing module (igs-pharma#309) needs of an order, read in the CALLER's transaction. It
 * is the only way it sees orders: no other module reads these tables. Never exposed to an app.
 */

type AnyCtx = Pick<Ctx, "tx"> | Pick<QueryCtx, "tx">;

/** The VAT rate of a product line, in basis points. */
const VAT_RATE_BP: Readonly<Record<string, number>> = { BE_6: 600, BE_21: 2_100 };

/** Never paid, or closed: its money went back or is on its way back. */
const NOT_INVOICEABLE: readonly OrderStatus[] = ["pending_payment", "cancelled", "expired"];

export type InvoiceRefusal = "not_paid" | "test_order" | "refunded";

export interface InvoiceSource {
  readonly orderId: string;
  readonly reference: string;
  readonly locale: OrderLocale;
  /** Why this order gets no invoice, or `null` when it may have one. */
  readonly refusal: InvoiceRefusal | null;
  /** When the payment came in (the order left `pending_payment`); `null` while unpaid. */
  readonly paidAt: Date | null;
  readonly totalCents: number;
  readonly vatCents: number;
  readonly lines: readonly {
    readonly cnk: string;
    readonly name: string;
    readonly quantity: number;
    readonly vatRateBp: number;
    readonly unitPriceCents: number;
    readonly lineTotalCents: number;
    readonly vatCents: number;
  }[];
  readonly deliveryMethod: DeliveryMethod;
  /** The delivery fee, `null` when there is none (pickup, or free delivery). */
  readonly delivery: {
    readonly feeCents: number;
    readonly vatRateBp: number;
    readonly vatCents: number;
  } | null;
}

/**
 * The order as an invoice needs it. `lock` takes the order's row lock (a command only), the one
 * `orders.refund.request` takes too: an invoice and a refund of the same order never cross.
 */
export async function loadInvoiceSource(
  ctx: AnyCtx,
  orderId: string,
  { lock }: { readonly lock: boolean },
): Promise<InvoiceSource> {
  const select = ctx.tx.select().from(ordersTable).where(eq(ordersTable.id, orderId));
  const [order] = lock ? await select.for("update") : await select;
  if (!order) throw notFound("orders.order_not_found");
  const lines = await ctx.tx
    .select()
    .from(orderLines)
    .where(eq(orderLines.orderId, order.id))
    .orderBy(asc(orderLines.cnk));
  const [payment] = await ctx.tx
    .select({ status: payments.status, provider: payments.provider })
    .from(payments)
    .where(eq(payments.orderId, order.id))
    .orderBy(desc(payments.createdAt), desc(payments.id))
    .limit(1);
  const [refund] = await ctx.tx
    .select({ id: refunds.id })
    .from(refunds)
    .where(and(eq(refunds.orderId, order.id), inArray(refunds.status, [...ACTIVE_REFUND_STATUSES])))
    .limit(1);
  const [paid] = await ctx.tx
    .select({ at: orderEvents.at })
    .from(orderEvents)
    .where(and(eq(orderEvents.orderId, order.id), eq(orderEvents.fromStatus, "pending_payment")))
    .orderBy(asc(orderEvents.at))
    .limit(1);

  const refusal: InvoiceRefusal | null =
    payment?.provider === "simulated"
      ? "test_order"
      : refund
        ? "refunded"
        : payment?.status !== "paid" ||
            NOT_INVOICEABLE.includes(order.status as OrderStatus) ||
            !paid
          ? "not_paid"
          : null;

  // the rate is a constant of this module: an order placed under another rate must not be relabelled
  if (vatOnDelivery(order.deliveryFeeCents) !== order.deliveryVatCents) {
    throw invariant("orders.delivery_vat_rate_unknown", { orderId: order.id });
  }
  return {
    orderId: order.id,
    reference: order.reference,
    locale: order.locale as OrderLocale,
    refusal,
    paidAt: refusal === "not_paid" ? null : (paid?.at ?? null),
    totalCents: order.totalCents,
    vatCents: order.vatCents,
    lines: lines.map((line) => {
      const vatRateBp = VAT_RATE_BP[line.vatClass];
      if (vatRateBp === undefined) {
        throw invariant("orders.vat_class_unknown", { orderId: order.id });
      }
      return {
        cnk: line.cnk,
        name: line.name,
        quantity: line.quantity,
        vatRateBp,
        unitPriceCents: line.unitPriceCents,
        lineTotalCents: line.lineTotalCents,
        vatCents: line.vatCents,
      };
    }),
    deliveryMethod: order.deliveryMethod === "delivery" ? "delivery" : "pickup",
    delivery:
      order.deliveryFeeCents > 0
        ? {
            feeCents: order.deliveryFeeCents,
            vatRateBp: DELIVERY_VAT_RATE_BP,
            vatCents: order.deliveryVatCents,
          }
        : null,
  };
}

/**
 * Throws `orders.order_not_found` unless this caller may open the order: the signed-in customer who
 * placed it, the guest's cart cookie, or its status link. The same check as `orders.order.get`.
 */
export async function assertOrderReadable(ctx: Ctx | QueryCtx, access: OrderAccess): Promise<void> {
  await requireReadableOrder(ctx, access);
}

export interface CompletedRefund {
  readonly refundId: string;
  readonly orderId: string;
}

/** The refund, when the money really went back (`refunded`), else `null`. */
export async function findCompletedRefund(
  ctx: AnyCtx,
  refundId: string,
): Promise<CompletedRefund | null> {
  const [row] = await ctx.tx
    .select({ refundId: refunds.id, orderId: refunds.orderId })
    .from(refunds)
    .where(and(eq(refunds.id, refundId), eq(refunds.status, "refunded")));
  return row ?? null;
}

/** The refunds completed since `since` (test payments left out), oldest first: the reconciliation. */
export async function listCompletedRefunds(
  ctx: AnyCtx,
  since: Date,
): Promise<readonly CompletedRefund[]> {
  return ctx.tx
    .select({ refundId: refunds.id, orderId: refunds.orderId })
    .from(refunds)
    .innerJoin(payments, eq(payments.id, refunds.paymentId))
    .where(
      and(
        eq(refunds.status, "refunded"),
        gte(refunds.settledAt, since),
        ne(payments.provider, "simulated"),
      ),
    )
    .orderBy(asc(refunds.settledAt), asc(refunds.id));
}
