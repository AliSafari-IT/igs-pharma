// igs-pharma#309: the invoice screens name every country and field of the module, and read codes well.
import { BUYER_COUNTRIES, BUYER_FIELDS } from "@igs/module-invoicing";
import { describe, expect, it } from "vitest";

import {
  BUYER_FIELD_LABELS,
  COUNTRY_LABELS,
  buyerIssueMessage,
  formatDay,
  invoiceErrorMessage,
} from "../src/components/invoice-labels";
import { listHref } from "../src/lib/list-query";

describe("invoice labels", () => {
  it("cover the module's countries and fields", () => {
    expect(Object.keys(COUNTRY_LABELS)).toEqual([...BUYER_COUNTRIES]);
    expect(Object.keys(BUYER_FIELD_LABELS)).toEqual([...BUYER_FIELDS]);
  });

  it("explain a refusal, and never print a raw code", () => {
    expect(invoiceErrorMessage("invoicing.order_refunded")).toMatch(/money went back/);
    expect(invoiceErrorMessage("constructor")).toBe("That didn't work. Try again.");
    expect(buyerIssueMessage("required")).toBe("Fill this in.");
    expect(buyerIssueMessage("invalid")).toMatch(/printed/);
  });

  it("write a day without shifting it to another time zone", () => {
    expect(formatDay("2026-12-31")).toBe("31 Dec 2026");
  });

  it("the pager keeps the list's type", () => {
    expect(listHref("/invoices", "a b", 2, { type: "invoice" })).toBe(
      "/invoices?type=invoice&q=a+b&page=2",
    );
  });
});
