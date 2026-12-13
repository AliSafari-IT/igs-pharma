import { isDomainError } from "@igs/kernel";
import { type OrderView, getOrder, simulatedOutcomesFrom } from "@igs/module-orders";
import { logger } from "@igs/observability/logger";
import { Alert, Button, Link, Price } from "@igs/ui";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";

import { StorefrontFrame } from "../../../../../components/storefront-frame";
import { orderHref, statusTokenOf, uuidOf } from "../../../../../lib/checkout-area";
import { cartActor, cartLocale } from "../../../../../server/cart";
import { simulatedPaymentsActive } from "../../../../../server/payments";
import { INTL_LOCALE } from "../../../../../server/storefront";
import { settleTestPaymentAction } from "./actions";

interface Props {
  readonly params: Promise<{ locale: string; id: string }>;
  readonly searchParams: Promise<{ t?: string | string[] }>;
}

export const metadata = { robots: { index: false, follow: false } };

/**
 * The TEST payment page of the preview before launch, in place of Mollie's: no money moves, the
 * shopper picks what the "bank" answers (paid, failed, cancelled, timed out, still pending, card
 * authorised, or the wrong amount) and the shop reacts as it will with Mollie. For the order's owner
 * only, while its simulated payment is not settled; anything else goes back to the order page.
 */
export default async function TestPaymentPage({ params, searchParams }: Props) {
  const { locale: rawLocale, id } = await params;
  const locale = cartLocale(rawLocale);
  const orderId = uuidOf(id);
  if (!orderId) notFound();
  const statusToken = statusTokenOf((await searchParams).t);
  const back = orderHref(locale, orderId, statusToken);
  if (!(await simulatedPaymentsActive())) redirect(back);

  let order: OrderView | null = null;
  let missing = false;
  try {
    const { actor, token } = await cartActor();
    order = await getOrder(
      { cartToken: token, orderId, ...(statusToken ? { statusToken } : {}) },
      actor,
    );
  } catch (error) {
    if (isDomainError(error) && error.code === "orders.order_not_found") missing = true;
    else logger.error({ event: "storefront.order_failed", err: error }, "storefront.order_failed");
  }
  if (missing) notFound();
  const outcomes =
    order?.status === "pending_payment" &&
    order.paymentProvider === "simulated" &&
    order.paymentStatus
      ? simulatedOutcomesFrom(order.paymentStatus)
      : [];
  if (!order || outcomes.length === 0) redirect(back);

  const t = await getTranslations({ locale, namespace: "testPayment" });
  const processing = order.paymentStatus === "pending" || order.paymentStatus === "authorized";

  return (
    <StorefrontFrame locale={locale} path={`/orders/${orderId}/test-payment`}>
      <div className="flex max-w-2xl flex-col gap-6">
        <h1 className="font-display text-3xl font-medium text-[var(--color-primary)]">
          {t("title")}
        </h1>
        <Alert variant="info" title={t("noMoneyTitle")} data-testid="test-payment-note">
          {t("noMoneyBody")}
        </Alert>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
          <dt>{t("reference")}</dt>
          <dd className="font-semibold tabular-nums">{order.reference}</dd>
          <dt>{t("amount")}</dt>
          <dd>
            <Price cents={order.totalCents} locale={INTL_LOCALE[locale]} />
          </dd>
        </dl>
        {processing ? (
          <p data-testid="test-payment-processing">
            {t(order.paymentStatus === "authorized" ? "authorizedNow" : "pendingNow")}
          </p>
        ) : null}
        <form action={settleTestPaymentAction} className="flex flex-col gap-3">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="orderId" value={orderId} />
          {statusToken ? <input type="hidden" name="t" value={statusToken} /> : null}
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 font-display text-xl font-semibold">{t("choose")}</legend>
            {outcomes.map((outcome) => (
              <div
                key={outcome}
                className="flex flex-col gap-2 rounded-[var(--radius-md)] border border-[var(--color-border)] p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <p className="text-[var(--color-text-muted)]" id={`outcome-${outcome}`}>
                  {t(`${outcome}Detail`)}
                </p>
                <Button
                  type="submit"
                  name="outcome"
                  value={outcome}
                  variant={outcome === "paid" ? "primary" : "secondary"}
                  className="min-h-[44px] shrink-0"
                  aria-describedby={`outcome-${outcome}`}
                  data-testid={`test-payment-${outcome}`}
                >
                  {t(outcome)}
                </Button>
              </div>
            ))}
          </fieldset>
        </form>
        <Link href={back}>{t("back")}</Link>
      </div>
    </StorefrontFrame>
  );
}
