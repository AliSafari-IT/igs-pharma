import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
// The end of the checkout form (igs-pharma#306): the total next to the button for every order, the
// terms and privacy links, and a button that itself says ordering means paying.
import de from "../../../packages/i18n/messages/de.json";
import en from "../../../packages/i18n/messages/en.json";
import fr from "../../../packages/i18n/messages/fr.json";
import nl from "../../../packages/i18n/messages/nl.json";

import { CheckoutForm, type DeliveryOffer } from "../src/components/checkout/checkout-form";
import { type DeliveryChoice, initialPlaceState } from "../src/lib/checkout-area";

// the Server Action brings the database and the kernel along; the form only needs a reference
vi.mock("../src/app/[locale]/checkout/actions", () => ({ placeOrderAction: vi.fn() }));

const messages = { nl, fr, de, en };
type Locale = keyof typeof messages;

const offer: DeliveryOffer = {
  feeCents: 495,
  isFree: false,
  freeFromCents: null,
  missingCents: null,
};

const render = (
  locale: Locale,
  delivery: DeliveryOffer | null = null,
  choice: DeliveryChoice = "pickup",
) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={messages[locale]} timeZone="Europe/Brussels">
      <CheckoutForm
        locale={locale}
        checkoutId="0192f000-0000-7000-8000-000000000001"
        intl={`${locale}-BE`}
        itemsCents={2_000}
        delivery={delivery}
        initial={{ ...initialPlaceState(null), delivery: choice }}
      />
    </NextIntlClientProvider>,
  );

/** The text of the element with this test id, up to `end`. */
const textOf = (html: string, testId: string, end: string) => {
  const start = html.indexOf(`data-testid="${testId}"`);
  if (start < 0) return null;
  return html
    .slice(html.indexOf(">", start) + 1, html.indexOf(end, start))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
};

describe("the end of the checkout form", () => {
  it("shows the total, VAT included, for a shop that only does pickup", () => {
    const html = render("en");
    const total = textOf(html, "checkout-to-pay", "</p>");
    expect(total).toContain("20.00");
    expect(total).toContain("incl. VAT");
    expect(html).not.toContain("checkout-delivery-line");
  });

  it("adds the delivery cost only when home delivery is chosen", () => {
    expect(textOf(render("en", offer, "pickup"), "checkout-to-pay", "</p>")).toContain("20.00");
    expect(textOf(render("en", offer, "delivery"), "checkout-to-pay", "</p>")).toContain("24.95");
  });

  it.each([
    ["nl", "Bestelling met betalingsverplichting"],
    ["fr", "Commande avec obligation de paiement"],
    ["de", "Zahlungspflichtig bestellen"],
    ["en", "Order with obligation to pay"],
  ] as const)("%s: the total, the terms, the button, then the note", (locale, button) => {
    const html = render(locale);
    expect(textOf(html, "place-order", "</button>")).toBe(button);
    for (const doc of ["terms", "privacy"]) {
      const link = html.match(new RegExp(`<a [^>]*href="/${locale}/legal/${doc}"[^>]*>`))?.[0];
      expect(link, doc).toContain('target="_blank"');
    }
    const order = [
      html.indexOf('data-testid="checkout-to-pay"'),
      html.indexOf('data-testid="checkout-terms"'),
      html.indexOf('data-testid="place-order"'),
      html.lastIndexOf(messages[locale].checkout.placeOrderNote.replaceAll("'", "&#x27;")),
    ];
    expect(order.every((at) => at > 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });
});
