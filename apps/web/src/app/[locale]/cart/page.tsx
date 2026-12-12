import { getFeatureFlags } from "@igs/config/feature-flags";
import {
  type CartView,
  type DeliveryQuote,
  cartProductNames,
  getCart,
  getDeliveryQuote,
} from "@igs/module-orders";
import { logger } from "@igs/observability/logger";
import { Alert, Button, EmptyState, Label, Link, Price, Select, formatPrice } from "@igs/ui";
import { getTranslations } from "next-intl/server";

import { StorefrontFrame } from "../../../components/storefront-frame";
import {
  isSuccessResult,
  productOf,
  productsOf,
  resultMessageKey,
  resultOf,
} from "../../../lib/cart-area";
import { cartActor, cartLocale } from "../../../server/cart";
import { INTL_LOCALE, localeOf } from "../../../server/storefront";
import { startCheckoutAction, updateCartLine } from "./actions";

interface Props {
  readonly params: Promise<{ locale: string }>;
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: Props) {
  const robots = { index: false, follow: false } as const;
  const locale = localeOf((await params).locale);
  if (!locale || !getFeatureFlags().cart) return { robots };
  const t = await getTranslations({ locale, namespace: "cart" });
  return { title: `${t("title")} · IGS-Pharma`, robots };
}

/**
 * The cart (igs-pharma#116): its lines with today's price, a quantity field per line (up to the
 * per-order limit) and a remove button, an indicative total, and "Checkout", which holds the stock
 * and opens the checkout page.
 * Every form posts to a Server Action and comes back here with a `?result=`, so it works without
 * JavaScript. A line whose product can no longer be bought stays, explained, until it is removed.
 * Stock is told per line, never as a count: a line the stock does not cover says so under its
 * quantity and blocks "Checkout" until it is lowered or removed; a raise above the stock is refused
 * on the spot (`stockShort`, naming the product) instead of at checkout.
 */
export default async function CartPage({ params, searchParams }: Props) {
  const locale = cartLocale((await params).locale);
  const query = await searchParams;
  const result = resultOf(query);
  const resultProductId = productOf(query);
  // the products the message is about: the refused raise or add, or what checkout found short
  const refusedIds =
    result === "stockShort" && resultProductId
      ? [resultProductId]
      : result === "short"
        ? productsOf(query)
        : [];
  const t = await getTranslations({ locale, namespace: "cart" });
  const intl = INTL_LOCALE[locale];

  let cart: CartView | null = null;
  // what home delivery would cost this basket (igs-pharma#202); `null` while it is off
  let quote: DeliveryQuote | null = null;
  // names of the refused products, from the cart's lines or, for one not in the cart, the catalogue
  const names = new Map<string, string>();
  try {
    const { actor, token } = await cartActor();
    cart = await getCart({ cartToken: token, locale }, actor);
    for (const line of cart.lines) if (line.name) names.set(line.productId, line.name);
    const missing = refusedIds.filter((id) => !names.has(id));
    if (missing.length > 0) {
      for (const [id, name] of await cartProductNames({ productIds: missing, locale }, actor)) {
        names.set(id, name);
      }
    }
    if (getFeatureFlags().homeDelivery) {
      quote = await getDeliveryQuote({ itemsTotalCents: cart.totalCents }, actor);
    }
  } catch (error) {
    logger.error({ event: "storefront.cart_failed", err: error }, "storefront.cart_failed");
  }

  // lines the stock does not cover today: marked on the line, and "Checkout" waits for them
  const shortLines = (cart?.lines ?? []).filter(
    (line) => line.sellable && line.stock !== null && line.stock !== "enough",
  );
  // a checkout refusal lists the products it named; an older link without them, today's short lines
  const shortNames: [string, string][] =
    refusedIds.length > 0
      ? refusedIds.flatMap((id): [string, string][] => {
          const name = names.get(id);
          return name ? [[id, name]] : [];
        })
      : shortLines.flatMap((line): [string, string][] =>
          line.name ? [[line.productId, line.name]] : [],
        );
  const resultTitle = (): string => {
    if (result !== "stockShort") return t(resultMessageKey(result ?? "failed"));
    const line = cart?.lines.find((l) => l.productId === resultProductId);
    const name = resultProductId ? names.get(resultProductId) : undefined;
    if (line && name) return t("resultStockShortNamed", { name, quantity: line.quantity });
    // an "Add to cart" refused: the product is not in the cart, so no quantity to tell
    return name ? t("resultStockShortNew", { name }) : t("resultStockShort");
  };

  return (
    <StorefrontFrame locale={locale} path="/cart">
      <div className="flex flex-col gap-6">
        <h1 className="font-display text-3xl font-medium text-[var(--color-primary)]">
          {t("title")}
        </h1>
        {result ? (
          <Alert
            variant={isSuccessResult(result) ? "success" : "error"}
            role={isSuccessResult(result) ? "status" : "alert"}
            title={resultTitle()}
            data-testid={`cart-result-${result}`}
          >
            {result === "short" && shortNames.length > 0 ? (
              <ul className="list-disc pl-5" data-testid="cart-short-names">
                {shortNames.map(([id, name]) => (
                  <li key={id}>{name}</li>
                ))}
              </ul>
            ) : null}
          </Alert>
        ) : null}
        {!cart ? (
          <Alert variant="error" title={t("unavailable")} />
        ) : cart.lines.length === 0 ? (
          <EmptyState title={t("empty")} data-testid="cart-empty">
            <Link href={`/${locale}`}>{t("continueShopping")}</Link>
          </EmptyState>
        ) : (
          <>
            <ul
              className="flex flex-col divide-y divide-[var(--color-border)]"
              data-testid="cart-lines"
            >
              {cart.lines.map((line) => {
                const fieldId = `qty-${line.productId}`;
                const stockId = `stock-${line.productId}`;
                const stockNote =
                  line.sellable && line.stock === "short"
                    ? t("lineShort")
                    : line.sellable && line.stock === "out"
                      ? t("lineOut")
                      : null;
                return (
                  <li
                    key={line.productId}
                    data-stock={line.stock ?? undefined}
                    className="flex flex-col gap-3 py-4 sm:flex-row sm:items-end sm:justify-between"
                  >
                    <div className="flex flex-col gap-1">
                      {line.sellable && line.cnk ? (
                        <Link href={`/${locale}/p/${line.cnk}`} className="font-semibold">
                          {line.name}
                        </Link>
                      ) : (
                        <p className="font-semibold">{t("noLongerAvailable")}</p>
                      )}
                      {line.unitPriceCents !== null ? (
                        <Price cents={line.unitPriceCents} locale={intl} vatLabel={t("each")} />
                      ) : line.sellable ? (
                        <p className="text-sm text-[var(--color-text-subtle)]">
                          {t("priceUnknown")}
                        </p>
                      ) : null}
                      {stockNote ? (
                        <p
                          id={stockId}
                          className="text-sm font-semibold text-[var(--color-error-text)]"
                          data-testid="cart-line-stock"
                        >
                          {stockNote}
                        </p>
                      ) : null}
                    </div>
                    <form action={updateCartLine} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="productId" value={line.productId} />
                      {line.sellable && line.maxQuantity !== null ? (
                        <>
                          <div className="flex flex-col gap-1">
                            <Label htmlFor={fieldId}>{t("quantity")}</Label>
                            <Select
                              id={fieldId}
                              name="quantity"
                              defaultValue={String(Math.min(line.quantity, line.maxQuantity))}
                              className="w-24"
                              aria-invalid={stockNote ? true : undefined}
                              aria-describedby={stockNote ? stockId : undefined}
                            >
                              {Array.from({ length: line.maxQuantity }, (_, i) => i + 1).map(
                                (n) => (
                                  <option key={n} value={n}>
                                    {n}
                                  </option>
                                ),
                              )}
                            </Select>
                          </div>
                          <Button type="submit" variant="secondary" className="min-h-[44px]">
                            {t("update")}
                          </Button>
                        </>
                      ) : null}
                      <Button
                        type="submit"
                        name="remove"
                        value="1"
                        variant="ghost"
                        className="min-h-[44px]"
                        aria-label={t("removeNamed", { name: line.name ?? t("noLongerAvailable") })}
                      >
                        {t("remove")}
                      </Button>
                    </form>
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-col items-start gap-3 border-t border-[var(--color-border)] pt-4">
              <p className="flex items-baseline gap-2">
                <span className="font-semibold">{t("total")}</span>
                <Price cents={cart.totalCents} locale={intl} vatLabel={t("vatIncluded")} />
              </p>
              <p className="text-sm text-[var(--color-text-subtle)]">{t("totalNote")}</p>
              {quote ? (
                <div
                  className="flex flex-col gap-1 text-sm"
                  data-testid="cart-delivery"
                  aria-live="polite"
                >
                  <p>
                    {quote.isFree
                      ? t("deliveryFreeNow")
                      : t("deliveryInfo", { price: formatPrice(quote.feeCents, intl) })}
                  </p>
                  {quote.missingCents !== null ? (
                    <p data-testid="cart-delivery-missing">
                      {t("deliveryMissing", { amount: formatPrice(quote.missingCents, intl) })}
                    </p>
                  ) : null}
                </div>
              ) : null}
              <form action={startCheckoutAction}>
                <input type="hidden" name="locale" value={locale} />
                <Button
                  type="submit"
                  disabled={!cart.lines.some((line) => line.sellable) || shortLines.length > 0}
                  aria-describedby={shortLines.length > 0 ? "checkout-blocked" : undefined}
                  className="min-h-[44px]"
                  data-testid="start-checkout"
                >
                  {t("checkout")}
                </Button>
              </form>
              {shortLines.length > 0 ? (
                <p id="checkout-blocked" className="text-sm text-[var(--color-error-text)]">
                  {t("checkoutBlocked")}
                </p>
              ) : null}
            </div>
          </>
        )}
      </div>
    </StorefrontFrame>
  );
}
