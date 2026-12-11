import { describe, expect, it } from "vitest";

import {
  customerListHref,
  customerListParams,
  customerName,
  customerSignInPath,
  looksLikeOrderReference,
} from "../src/components/customer-labels";

describe("the Customers list's query string (#279)", () => {
  it("reads the search, a known status and the page; anything else falls back", () => {
    expect(customerListParams({ q: "  marie ", status: "suspended", page: "3" })).toEqual({
      q: "marie",
      status: "suspended",
      page: 3,
    });
    expect(customerListParams({ status: "deleted", page: "-2" })).toEqual({
      q: "",
      status: undefined,
      page: 1,
    });
    expect(customerListParams({ q: ["a", "b"], page: "99999" })).toMatchObject({
      q: "a",
      page: 10_000,
    });
    expect(customerListParams({ q: "x".repeat(150) }).q).toHaveLength(100);
  });

  it("keeps the search and the status filter in the pager's links", () => {
    expect(customerListHref({ q: "an", status: "active" }, 2)).toBe(
      "/customers?q=an&status=active&page=2",
    );
    expect(customerListHref({ q: "", status: undefined }, 1)).toBe("/customers?page=1");
  });
});

describe("order numbers, links and names", () => {
  it("recognises an order number in the search, in any case", () => {
    expect(looksLikeOrderReference("IGS-2026-000123")).toBe(true);
    expect(looksLikeOrderReference(" igs-2026-0001234 ")).toBe(true);
    expect(looksLikeOrderReference("IGS-2026")).toBe(false);
    expect(looksLikeOrderReference("marie@example.test")).toBe(false);
  });

  it("opens the webshop sign-in in the customer's language, Dutch for an unknown one", () => {
    expect(customerSignInPath("fr")).toBe("/fr/account/sign-in");
    expect(customerSignInPath("xx")).toBe("/nl/account/sign-in");
  });

  it("names an account without a name (a code sign-in) plainly", () => {
    expect(customerName("  ")).toBe("(no name given)");
    expect(customerName("Marie Dubois")).toBe("Marie Dubois");
  });
});
