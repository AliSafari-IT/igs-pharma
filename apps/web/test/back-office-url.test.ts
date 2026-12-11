// The customer sign-in's link to the staff sign-in: the configured origin only, nothing without one.
import { afterEach, describe, expect, it, vi } from "vitest";

import { backOfficeSignInUrl } from "../src/server/back-office-url";

afterEach(() => vi.unstubAllEnvs());

describe("backOfficeSignInUrl", () => {
  it("links to the back-office sign-in, the configured origin only", () => {
    vi.stubEnv("BACK_OFFICE_URL", "https://platform.igs-pharma.be/some/path?x=1");
    expect(backOfficeSignInUrl()).toBe("https://platform.igs-pharma.be/sign-in");
  });

  it("gives no link without a valid http(s) address", () => {
    vi.stubEnv("BACK_OFFICE_URL", "");
    expect(backOfficeSignInUrl()).toBeUndefined();
    vi.stubEnv("BACK_OFFICE_URL", "not a url");
    expect(backOfficeSignInUrl()).toBeUndefined();
    vi.stubEnv("BACK_OFFICE_URL", "javascript:alert(1)");
    expect(backOfficeSignInUrl()).toBeUndefined();
  });
});
