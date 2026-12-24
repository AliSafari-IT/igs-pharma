import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { getFeatureFlags } from "./feature-flags";

describe("home delivery flag", () => {
  const unsetFlags = () => {
    // biome-ignore lint/performance/noDelete: unset, not the string "undefined"
    delete process.env["NEXT_PUBLIC_FEATURE_CART"];
    // biome-ignore lint/performance/noDelete: unset, not the string "undefined"
    delete process.env["NEXT_PUBLIC_FEATURE_HOME_DELIVERY"];
  };
  beforeEach(unsetFlags);
  afterEach(unsetFlags);

  it("is off by default", () => {
    expect(getFeatureFlags().homeDelivery).toBe(false);
  });

  it("needs the cart as well", () => {
    process.env["NEXT_PUBLIC_FEATURE_HOME_DELIVERY"] = "true";
    expect(getFeatureFlags().homeDelivery).toBe(false);
    process.env["NEXT_PUBLIC_FEATURE_CART"] = "true";
    expect(getFeatureFlags().homeDelivery).toBe(true);
  });
});

describe("invoices flag (#309)", () => {
  afterEach(() => {
    // biome-ignore lint/performance/noDelete: unset, not the string "undefined"
    delete process.env["NEXT_PUBLIC_FEATURE_INVOICES"];
    // biome-ignore lint/performance/noDelete: unset, not the string "undefined"
    delete process.env["NEXT_PUBLIC_FEATURE_COMPANY_INVOICES"];
  });

  it("is off by default and on only with `true`", () => {
    expect(getFeatureFlags().invoices).toBe(false);
    process.env["NEXT_PUBLIC_FEATURE_INVOICES"] = "true";
    expect(getFeatureFlags().invoices).toBe(true);
  });

  it("for companies (#311) is off by default and needs invoices as well", () => {
    expect(getFeatureFlags().companyInvoices).toBe(false);
    process.env["NEXT_PUBLIC_FEATURE_COMPANY_INVOICES"] = "true";
    expect(getFeatureFlags().companyInvoices).toBe(false);
    process.env["NEXT_PUBLIC_FEATURE_INVOICES"] = "true";
    expect(getFeatureFlags().companyInvoices).toBe(true);
  });
});
