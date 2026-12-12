"use server";

import { isDomainError } from "@igs/kernel";
import { getCart, newCartToken, setCartLine, startCheckout } from "@igs/module-orders";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import {
  CART_COOKIE,
  type CartResult,
  cartCookieOptions,
  productIdOf,
  quantityOf,
  resultOfCode,
  shortProductIds,
} from "../../../lib/cart-area";
import { cartActor, cartLocale } from "../../../server/cart";
import { requestOrigin } from "../../../server/customer";
import { checkListToken, loadListEntries } from "../../../server/list-link";

/**
 * The cart's Server Actions (igs-pharma#116). Each answers with a redirect to the cart page and a
 * `?result=` key, so the forms work without JavaScript. Only a product id and a quantity travel in a
 * form: the price, the limits and whose cart it is are decided on the server.
 */

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/**
 * `redirect` throws, so it is always called OUTSIDE a try block. A `stockShort` names its product
 * with `&product=`, a `short` checkout refusal its products with `&products=` (product ids only,
 * never a stock count, nothing personal), so the page can say which products they are.
 */
function back(locale: string, result: CartResult, productIds: readonly string[] = []): never {
  const key = result === "stockShort" ? "product" : result === "short" ? "products" : null;
  const ids = key ? productIds.slice(0, key === "product" ? 1 : undefined).join(",") : "";
  redirect(`/${locale}/cart?result=${result}${key && ids ? `&${key}=${ids}` : ""}`);
}

/** "Add to cart" on a product page: one more of it, up to the per-order limit. */
export async function addToCart(form: FormData): Promise<void> {
  const locale = cartLocale(text(form, "locale"));
  const productId = productIdOf(form.get("productId"));
  if (!productId) back(locale, "failed");

  let { actor, token } = await cartActor();
  // a guest's first add mints the cookie; a customer's cart needs none
  if (actor.type === "anonymous" && !token) {
    token = newCartToken();
    (await cookies()).set(CART_COOKIE, token, cartCookieOptions);
  }
  let result: CartResult = "added";
  try {
    const cart = await getCart({ cartToken: token, locale }, actor);
    const current = cart.lines.find((line) => line.productId === productId)?.quantity ?? 0;
    await setCartLine(
      { cartToken: token, productId, quantity: current + 1, withinStock: true },
      actor,
      { origin: await requestOrigin() },
    );
  } catch (error) {
    if (!isDomainError(error)) throw error;
    result = resultOfCode(error.code);
  }
  back(locale, result, productId ? [productId] : []);
}

/**
 * The quantity field of a cart line; 0 (or "Remove") takes the line out. A raise above what is in
 * stock is refused (`stockShort`) and the line keeps its quantity, so the shopper hears it on the
 * line they changed and not at checkout.
 */
export async function updateCartLine(form: FormData): Promise<void> {
  const locale = cartLocale(text(form, "locale"));
  const productId = productIdOf(form.get("productId"));
  const quantity = text(form, "remove") === "1" ? 0 : quantityOf(form.get("quantity"));
  if (!productId || quantity === null) back(locale, "failed");

  const { actor, token } = await cartActor();
  // a guest without a cookie has no cart: nothing to change
  if (actor.type === "anonymous" && !token) back(locale, "failed");
  let result: CartResult = quantity === 0 ? "removed" : "updated";
  try {
    await setCartLine({ cartToken: token, productId, quantity, withinStock: true }, actor, {
      origin: await requestOrigin(),
    });
  } catch (error) {
    if (!isDomainError(error)) throw error;
    result = resultOfCode(error.code);
  }
  back(locale, result, productId ? [productId] : []);
}

/**
 * "Checkout" on the cart (and "Start again" on a lapsed checkout): re-prices the cart and holds its
 * stock, then opens the checkout page. A refusal (short, no longer sellable, empty) comes back to
 * the cart with its `?result=`.
 */
export async function startCheckoutAction(form: FormData): Promise<void> {
  const locale = cartLocale(text(form, "locale"));
  const { actor, token } = await cartActor();
  if (actor.type === "anonymous" && !token) back(locale, "empty");
  let checkoutId: string | null = null;
  let result: CartResult = "failed";
  let refused: string[] = [];
  try {
    ({ checkoutId } = await startCheckout({ cartToken: token, locale }, actor, {
      origin: await requestOrigin(),
    }));
  } catch (error) {
    if (!isDomainError(error)) throw error;
    result = resultOfCode(error.code);
    const products = error.details?.["products"];
    // the ids the refusal named, so the cart lists exactly those; the counts are dropped
    if (result === "short") refused = shortProductIds(typeof products === "string" ? products : "");
  }
  if (!checkoutId) back(locale, result, refused);
  redirect(`/${locale}/checkout/${checkoutId}`);
}

/**
 * "Add to cart" on the page an "Order my list" link opens (igs-pharma#218): every product of the list
 * that is still sold, in stock and not in the cart yet, once (the list holds no quantities); a line
 * the cart already has is never changed (`onlyIfAbsent`, decided under the cart lock). The answer:
 * `listAdded`, `listPartly` (some could not be ordered), `listFull` (some did not fit), or, when nothing
 * was added and nothing was there already, `unavailable`. The token is checked again here: a forged or
 * expired one adds nothing and goes back to the page, which explains. An unexpected failure is thrown,
 * as for every cart action: what was added before it stays.
 */
export async function addListToCart(form: FormData): Promise<void> {
  const locale = cartLocale(text(form, "locale"));
  const tokenValue = text(form, "l");
  const check = checkListToken(tokenValue);
  if (!check.ok) redirect(`/${locale}/cart/from-list?l=${encodeURIComponent(tokenValue)}`);

  let { actor, token } = await cartActor();
  if (actor.type === "anonymous" && !token) {
    token = newCartToken();
    (await cookies()).set(CART_COOKIE, token, cartCookieOptions);
  }
  let result: CartResult;
  try {
    const entries = await loadListEntries(check.cnks, locale);
    const origin = await requestOrigin();
    let inCart = 0; // added now, or there already
    let gone = false;
    let full = false;
    for (const { product } of entries) {
      if (!product || product.status === "out") {
        gone = true;
        continue;
      }
      try {
        await setCartLine(
          { cartToken: token, productId: product.id, quantity: 1, onlyIfAbsent: true },
          actor,
          { origin },
        );
        inCart += 1;
      } catch (error) {
        if (!isDomainError(error)) throw error;
        if (error.code === "orders.cart_full") full = true;
        else gone = true;
      }
    }
    result =
      inCart === 0
        ? full
          ? "full"
          : "unavailable"
        : full
          ? "listFull"
          : gone
            ? "listPartly"
            : "listAdded";
  } catch (error) {
    if (!isDomainError(error)) throw error;
    result = resultOfCode(error.code);
  }
  back(locale, result);
}
