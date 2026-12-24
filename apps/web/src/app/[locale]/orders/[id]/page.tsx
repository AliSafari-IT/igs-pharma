import { getFeatureFlags } from "@igs/config/feature-flags";
import { isDomainError } from "@igs/kernel";
import { type OrderInvoicing, getOrderInvoicing } from "@igs/module-invoicing";
import { type OrderView, getOrder } from "@igs/module-orders";
import { logger } from "@igs/observability/logger";
import { Alert, Button, Link, Price } from "@igs/ui";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { InvoiceForm } from "../../../../components/order/invoice-form";
import { StorefrontFrame } from "../../../../components/storefront-frame";
import {
  payReturnOf,
  paymentNoticeOf,
  statusMessageKey,
  statusTokenOf,
  uuidOf,
} from "../../../../lib/checkout-area";
import type { InvoiceValues } from "../../../../lib/invoice-area";
import { cartActor, cartLocale } from "../../../../server/cart";
import { checkoutProfile } from "../../../../server/checkout-profile";
import {
  paymentsSetup,
  refreshPayment,
  simulatedPaymentsActive,
} from "../../../../server/payments";
import { INTL_LOCALE } from "../../../../server/storefront";

interface Props {
  readonly params: Promise<{ locale: string; id: string }>;
  readonly searchParams: Promise<{ payment?: string | string[]; t?: string | string[] }>;
}

/** Payment statuses that may have moved on at Mollie since we last heard. */
const UNSETTLED = new Set(["open", "pending", "authorized"]);

export const metadata = { robots: { index: false, follow: false } };

/**
 * An order's page (igs-pharma#116, Sprint 3 E2), for its owner only: the reference to quote, where
 * it stands, what was ordered. While the order waits for payment it offers "Pay now" (a link to
 * `./pay`, which sends the shopper to Mollie); without payment configured it says so plainly, and
 * nothing suggests the order was paid. Mollie sends the shopper back here, so an unsettled payment
 * is re-read once on view. In the preview before launch "Pay now" opens the TEST payment page, and a
 * test payment says so here: no money was charged.
 */
export default async function OrderPage({ params, searchParams }: Props) {
  const { locale: rawLocale, id } = await params;
  const query = await searchParams;
  const payReturn = payReturnOf(query.payment);
  const statusToken = statusTokenOf(query.t);
  const locale = cartLocale(rawLocale);
  const orderId = uuidOf(id);
  if (!orderId) notFound();
  const t = await getTranslations({ locale, namespace: "order" });
  const tInvoice = await getTranslations({ locale, namespace: "invoice" });
  const intl = INTL_LOCALE[locale];

  const payments = paymentsSetup();
  const simulated = await simulatedPaymentsActive();
  let order: OrderView | null = null;
  let invoicing: OrderInvoicing | null = null;
  let buyer: InvoiceValues | null = null;
  try {
    const { actor, token } = await cartActor();
    const read = { cartToken: token, orderId, ...(statusToken ? { statusToken } : {}) };
    order = await getOrder(read, actor);
    if (
      payments &&
      order.paymentProvider === "mollie" &&
      order.status === "pending_payment" &&
      order.paymentStatus &&
      UNSETTLED.has(order.paymentStatus)
    ) {
      await refreshPayment(orderId, payments);
      order = await getOrder(read, actor);
    }
    // the invoice and its credit note (igs-pharma#309); asking for one only while it is switched on
    invoicing = await getOrderInvoicing(read, actor);
    if (invoicing.canRequest && getFeatureFlags().invoices) {
      // a guest's form shows the delivery address, which this page shows anyway, but never the name
      // of the order's contact: whoever holds the status link would read it
      const profile = await checkoutProfile(actor);
      const address = order.deliveryAddress ?? profile?.address;
      buyer = {
        kind: "private",
        name: profile?.name ?? "",
        street: address?.street ?? "",
        postalCode: address?.postalCode ?? "",
        city: address?.city ?? "",
        country: "BE",
        vatNumber: "",
      };
    }
  } catch (error) {
    if (isDomainError(error) && error.code === "orders.order_not_found") notFound();
    logger.error({ event: "storefront.order_failed", err: error }, "storefront.order_failed");
  }

  return (
    <StorefrontFrame locale={locale} path={`/orders/${orderId}`}>
      <div className="flex flex-col gap-6">
        {!order ? (
          <Alert variant="error" title={t("unavailable")} />
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <h1 className="font-display text-3xl font-medium text-[var(--color-primary)]">
                {t("title")}
              </h1>
              <p>
                {t("reference")}{" "}
                <strong data-testid="order-reference" className="tabular-nums">
                  {order.reference}
                </strong>
              </p>
              <p data-testid="order-status">
                {t("status")}: <strong>{t(statusMessageKey(order.status))}</strong>
              </p>
            </div>
            {statusToken ? (
              <Alert variant="info" title={t("statusLinkTitle")} data-testid="status-link">
                {t("statusLinkBody")}
              </Alert>
            ) : null}
            {payReturn === "amountMismatch" ? (
              <Alert
                variant="error"
                title={t("paymentAmountMismatch")}
                data-testid="payment-amount-mismatch"
              >
                {t("paymentAmountMismatchDetail")}
              </Alert>
            ) : null}
            {payReturn === "unavailable" ? (
              <Alert
                variant="error"
                title={t("paymentUnavailable")}
                data-testid="payment-unavailable"
              >
                {t("paymentUnavailableDetail")}
              </Alert>
            ) : null}
            <PaymentNotice
              notice={paymentNoticeOf(
                order.status,
                order.paymentStatus,
                order.paymentProvider === "simulated" ? simulated : payments !== null,
              )}
              payHref={`/${locale}/orders/${orderId}/pay${statusToken ? `?t=${statusToken}` : ""}`}
              cartHref={`/${locale}/cart`}
              test={order.paymentProvider === "simulated"}
              t={t}
            />
            {order.paymentProvider === "simulated" ? (
              <TestPaymentNote
                finishHref={
                  simulated &&
                  order.status === "pending_payment" &&
                  (order.paymentStatus === "pending" || order.paymentStatus === "authorized")
                    ? `/${locale}/orders/${orderId}/test-payment${statusToken ? `?t=${statusToken}` : ""}`
                    : null
                }
                t={t}
              />
            ) : null}
            {order.tracking ? (
              <section
                aria-labelledby="order-tracking"
                className="flex flex-col gap-2"
                data-testid="order-tracking"
              >
                <h2 id="order-tracking" className="font-display text-xl font-semibold">
                  {t("trackingTitle")}
                </h2>
                <p>
                  {t("trackingNumber")}:{" "}
                  <strong className="tabular-nums">{order.tracking.number}</strong>
                </p>
                {order.tracking.url ? (
                  <p>
                    <Link href={order.tracking.url} rel="noreferrer noopener" target="_blank">
                      {t("trackingLink")}
                    </Link>
                  </p>
                ) : null}
              </section>
            ) : null}
            {order.needsReview ? (
              <div
                role="note"
                className="rounded-[var(--radius-md)] border-l-4 border-[var(--color-accent)] bg-[var(--color-accent-subtle)] p-4 text-[var(--color-text)]"
              >
                {t("pharmacistReview")}
              </div>
            ) : null}
            <section aria-labelledby="order-lines" className="flex flex-col gap-3">
              <h2 id="order-lines" className="font-display text-xl font-semibold">
                {t("lines")}
              </h2>
              <ul className="flex flex-col divide-y divide-[var(--color-border)]">
                {order.lines.map((line) => (
                  <li key={line.productId} className="flex flex-wrap justify-between gap-2 py-3">
                    <span>
                      {line.quantity} × {line.name}
                    </span>
                    <Price cents={line.lineTotalCents} locale={intl} />
                  </li>
                ))}
              </ul>
              {order.deliveryMethod === "delivery" ? (
                <p className="flex items-baseline gap-2" data-testid="order-delivery-fee">
                  <span>{t("deliveryCost")}</span>
                  {order.deliveryFeeCents === 0 ? (
                    <strong>{t("deliveryFree")}</strong>
                  ) : (
                    <Price cents={order.deliveryFeeCents} locale={intl} />
                  )}
                </p>
              ) : null}
              <p className="flex items-baseline gap-2">
                <span className="font-semibold">{t("total")}</span>
                <Price cents={order.totalCents} locale={intl} vatLabel={t("vatIncluded")} />
              </p>
            </section>
            {order.deliveryMethod === "delivery" && order.deliveryAddress ? (
              <section aria-labelledby="order-delivery" className="flex flex-col gap-2">
                <h2 id="order-delivery" className="font-display text-xl font-semibold">
                  {t("deliveryTitle")}
                </h2>
                <p>{t("deliveryHome")}</p>
                <address className="not-italic" data-testid="order-delivery-address">
                  {order.deliveryAddress.street}
                  <br />
                  {order.deliveryAddress.postalCode} {order.deliveryAddress.city}
                </address>
              </section>
            ) : null}
            {invoicing && (invoicing.documents.length > 0 || buyer) ? (
              <section aria-labelledby="order-invoice" className="flex flex-col gap-2">
                <h2 id="order-invoice" className="font-display text-xl font-semibold">
                  {tInvoice("title")}
                </h2>
                {invoicing.documents.length > 0 ? (
                  <ul className="flex flex-col" data-testid="order-invoices">
                    {invoicing.documents.map((document) => (
                      <li key={document.documentId}>
                        {/* a plain link: a download, never prefetched */}
                        <a
                          href={`/${locale}/orders/${orderId}/invoices/${document.documentId}${statusToken ? `?t=${statusToken}` : ""}`}
                          className="inline-flex min-h-[44px] items-center underline underline-offset-2"
                        >
                          {tInvoice(
                            document.type === "invoice" ? "downloadInvoice" : "downloadCreditNote",
                            { reference: document.reference },
                          )}
                        </a>
                        {document.transmission ? (
                          <span
                            className="block text-sm text-[var(--color-text-subtle)]"
                            data-testid="invoice-peppol"
                          >
                            {tInvoice(
                              ["sent", "delivered"].includes(document.transmission.status)
                                ? "peppolSent"
                                : "peppolWaiting",
                            )}
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {buyer ? (
                  <InvoiceForm
                    locale={locale}
                    orderId={orderId}
                    statusToken={statusToken}
                    companies={getFeatureFlags().companyInvoices}
                    initial={{ values: buyer, errors: {}, failure: null }}
                  />
                ) : null}
              </section>
            ) : null}
            <Link href={`/${locale}`}>{t("continueShopping")}</Link>
          </>
        )}
      </div>
    </StorefrontFrame>
  );
}

/** The order was paid (or is being paid) with a test payment of the preview: nothing was charged. */
function TestPaymentNote({
  finishHref,
  t,
}: {
  readonly finishHref: string | null;
  readonly t: (key: string) => string;
}) {
  return (
    <div
      role="note"
      className="flex flex-col items-start gap-2 rounded-[var(--radius-md)] border-l-4 border-[var(--color-accent)] bg-[var(--color-accent-subtle)] p-4 text-[var(--color-text)]"
      data-testid="test-payment-done"
    >
      <p>{t("testPaymentNote")}</p>
      {finishHref ? (
        // a plain link: the test payment page settles nothing on its own
        <a href={finishHref} className="font-semibold underline" data-testid="test-payment-finish">
          {t("testPaymentFinish")}
        </a>
      ) : null}
    </div>
  );
}

function PaymentNotice({
  notice,
  payHref,
  cartHref,
  test,
  t,
}: {
  readonly notice: ReturnType<typeof paymentNoticeOf>;
  readonly payHref: string;
  readonly cartHref: string;
  /** "Pay now" opens the test payment page (the preview). */
  readonly test: boolean;
  readonly t: (key: string) => string;
}) {
  switch (notice) {
    case "pay":
      return (
        <div className="flex flex-col items-start gap-3" data-testid="payment-pay">
          <p>{t(test ? "payDetailTest" : "payDetail")}</p>
          {/* a plain link, never prefetched: following it starts the payment */}
          <Button asChild variant="primary" size="lg">
            <a href={payHref}>{t("payNow")}</a>
          </Button>
        </div>
      );
    case "paymentSoon":
      return (
        <Alert variant="info" title={t("paymentSoon")} data-testid="payment-soon">
          {t("paymentSoonDetail")}
        </Alert>
      );
    case "paymentProcessing":
      return (
        <Alert variant="info" title={t("paymentProcessing")} data-testid="payment-processing">
          {t("paymentProcessingDetail")}
        </Alert>
      );
    case "paymentFailed":
      return (
        <Alert variant="error" title={t("paymentFailed")} data-testid="payment-failed">
          {t("paymentFailedDetail")} <Link href={cartHref}>{t("backToCart")}</Link>
        </Alert>
      );
    case "stockShort":
      return (
        <Alert variant="info" title={t("stockShort")} data-testid="payment-stock-short">
          {t("stockShortDetail")}
        </Alert>
      );
    default:
      return null;
  }
}
