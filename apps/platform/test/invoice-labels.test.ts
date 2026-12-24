// igs-pharma#309: the invoice screens name every country and field of the module, and read codes well.
import { BUYER_COUNTRIES, BUYER_FIELDS, TRANSMISSION_STATUSES } from "@igs/module-invoicing";
import { describe, expect, it } from "vitest";

import {
  BUYER_FIELD_LABELS,
  COUNTRY_LABELS,
  TRANSMISSION_LABELS,
  buyerIssueMessage,
  formatDay,
  invoiceErrorMessage,
  transmissionNote,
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
    expect(buyerIssueMessage("invalid", "vatNumber")).toMatch(/company number/);
  });

  it("say how far a company's document got over Peppol, and what to do (#311)", () => {
    expect(Object.keys(TRANSMISSION_LABELS)).toEqual([...TRANSMISSION_STATUSES]);
    expect(transmissionNote({ status: "failed", errorCode: "br_co_16" })).toMatch(/\(br_co_16\)/);
    expect(transmissionNote({ status: "not_reachable", errorCode: null })).toMatch(/PDF/);
    expect(transmissionNote({ status: "waiting", errorCode: "unavailable" })).toMatch(/by itself/);
    expect(transmissionNote({ status: "delivered", errorCode: null })).toBeNull();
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
