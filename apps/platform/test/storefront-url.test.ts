// The back-office's link to the webshop: the configured origin only, nothing without a valid one.
import { afterEach, describe, expect, it, vi } from "vitest";

import { storefrontUrl } from "../src/server/storefront-url";

afterEach(() => vi.unstubAllEnvs());

describe("storefrontUrl", () => {
  it("links to the configured storefront, the origin only", () => {
    vi.stubEnv("STOREFRONT_URL", "https://igs-pharma.be/some/path?x=1");
    expect(storefrontUrl()).toBe("https://igs-pharma.be/");
    expect(storefrontUrl("/nl/account/sign-up")).toBe("https://igs-pharma.be/nl/account/sign-up");
  });

  it("gives no link without a valid address", () => {
    vi.stubEnv("STOREFRONT_URL", "");
    expect(storefrontUrl()).toBeUndefined();
    vi.stubEnv("STOREFRONT_URL", "not a url");
    expect(storefrontUrl()).toBeUndefined();
    vi.stubEnv("STOREFRONT_URL", "javascript:alert(1)");
    expect(storefrontUrl()).toBeUndefined();
  });
});
