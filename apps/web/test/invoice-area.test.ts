import { describe, expect, it } from "vitest";
// igs-pharma#309: the invoice form's fields, countries and messages match the invoicing module.
import de from "../../../packages/i18n/messages/de.json";
import en from "../../../packages/i18n/messages/en.json";
import fr from "../../../packages/i18n/messages/fr.json";
import nl from "../../../packages/i18n/messages/nl.json";

import {
  INVOICE_COUNTRIES,
  INVOICE_FIELDS,
  INVOICE_KINDS,
  invoiceErrors,
  invoiceFailureOf,
} from "../src/lib/invoice-area";

/** BUYER_FIELDS and BUYER_COUNTRIES of @igs/module-invoicing (not importable here: server-only). */
const BUYER_FIELDS = ["name", "street", "postalCode", "city", "country", "vatNumber"];
const BUYER_COUNTRIES = ["BE", "NL", "LU", "FR", "DE"];

const messages = [nl, fr, de, en].map((file) => file.invoice as Record<string, string>);

describe("the invoice form", () => {
  it("has the module's fields and countries", () => {
    expect(INVOICE_FIELDS).toEqual(BUYER_FIELDS);
    expect(INVOICE_COUNTRIES).toEqual(BUYER_COUNTRIES);
    for (const texts of messages) {
      for (const code of INVOICE_COUNTRIES) expect(texts[`country${code}`]).toBeTruthy();
    }
  });

  it("puts each issue under its field, in every language", () => {
    for (const kind of INVOICE_KINDS) {
      for (const field of INVOICE_FIELDS) {
        for (const code of ["required", "too_long", "invalid"]) {
          const key = invoiceErrors([{ path: `buyer.${field}`, code }], kind)[field];
          expect(key).toBeTruthy();
          for (const texts of messages) expect(texts[key as string], key).toBeTruthy();
        }
      }
    }
    expect(invoiceErrors([{ path: "orderId", code: "invalid" }], "private")).toEqual({});
    expect(invoiceErrors(undefined, "private")).toEqual({});
  });

  it("says why no invoice was made", () => {
    expect(invoiceFailureOf("invoicing.order_refunded")).toBe("failureNotPossible");
    expect(invoiceFailureOf("invoicing.seller_not_ready")).toBe("failureNotReady");
    expect(invoiceFailureOf("kernel.validation_failed")).toBe("failureGeneric");
  });
});
