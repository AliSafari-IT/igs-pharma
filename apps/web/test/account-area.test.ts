// The signed-in account pages' pure rules (igs-pharma#115 PR C): the result keys the Server Actions
// redirect with, the "return to" path after signing in again, and the header's cookie check.
import { describe, expect, it } from "vitest";

import {
  ACCOUNT_RESULTS,
  bannerReturnPath,
  hasCustomerSessionCookie,
  isSuccessResult,
  resultMessageKey,
  resultOf,
  safeNext,
} from "../src/lib/account-area";

describe("resultOf", () => {
  it("accepts only the keys the pages send", () => {
    for (const result of ACCOUNT_RESULTS) expect(resultOf({ result })).toBe(result);
    for (const bad of ["", "nope", "ProfileSaved", "<script>"]) {
      expect(resultOf({ result: bad }), bad).toBeNull();
    }
    expect(resultOf({})).toBeNull();
    expect(resultOf({ result: ["requested", "failed"] })).toBeNull();
  });

  it("every result has a message key and a tone", () => {
    expect(resultMessageKey("profileSaved")).toBe("resultProfileSaved");
    expect(resultMessageKey("freshRequired")).toBe("resultFreshRequired");
    expect(ACCOUNT_RESULTS.filter(isSuccessResult)).toEqual([
      "profileSaved",
      "addressSaved",
      "addressRemoved",
      "addressPrimarySet",
      "consentSaved",
      "requested",
    ]);
  });
});

describe("safeNext", () => {
  it("allows the account area only", () => {
    for (const ok of ["/account", "/account/security", "/account/privacy", "/account/profile"]) {
      expect(safeNext(ok), ok).toBe(ok);
    }
  });

  it("refuses anything that could leave the site or the account area", () => {
    for (const bad of [
      "",
      "/",
      "/nl",
      "//evil.example",
      "https://evil.example/account",
      "/account/",
      "/account//evil.example",
      "/account/../admin",
      "/account/security?x=1",
      "/account/security#top",
      "/accounts",
      "/early-access",
      "/account\\evil",
      "javascript:alert(1)",
    ]) {
      expect(safeNext(bad), bad).toBeNull();
    }
    expect(safeNext(undefined)).toBeNull();
    expect(safeNext(["/account"])).toBeNull();
  });
});

describe("hasCustomerSessionCookie", () => {
  it("finds the customer session cookie, with or without the Secure prefix", () => {
    expect(hasCustomerSessionCookie("igs-c.session_token=abc.def")).toBe(true);
    expect(hasCustomerSessionCookie("a=1; __Secure-igs-c.session_token=abc.def; b=2")).toBe(true);
  });

  it("ignores everything else, staff cookies included", () => {
    expect(hasCustomerSessionCookie(null)).toBe(false);
    expect(hasCustomerSessionCookie("")).toBe(false);
    expect(hasCustomerSessionCookie("igs-c.session_token=")).toBe(false);
    expect(hasCustomerSessionCookie("better-auth.session_token=abc")).toBe(false);
    expect(hasCustomerSessionCookie("x-igs-c.session_token=abc")).toBe(false);
  });

  it("with CUSTOMER_AUTH_MODE=app-auth, finds app-auth's cookie and only that one", () => {
    expect(hasCustomerSessionCookie("a=1; __Host-igs-c.sid=tok; b=2", "app-auth")).toBe(true);
    expect(hasCustomerSessionCookie("igs-c.sid=tok", "app-auth")).toBe(true);
    expect(hasCustomerSessionCookie("__Secure-igs-c.session_token=x", "app-auth")).toBe(false);
    expect(hasCustomerSessionCookie("__Host-igs-s.sid=tok", "app-auth")).toBe(false);
    expect(hasCustomerSessionCookie("__Host-igs-c.sid=", "app-auth")).toBe(false);
  });
});

describe("bannerReturnPath", () => {
  it("keeps a path below the locale, with its query", () => {
    expect(bannerReturnPath("/c/vitamins?page=2")).toBe("/c/vitamins?page=2");
    expect(bannerReturnPath("")).toBe("");
  });
  it("never leaves the site", () => {
    for (const bad of [
      "//evil.example",
      "/\\evil.example",
      "https://evil.example",
      "/a//b",
      "/a b",
    ]) {
      expect(bannerReturnPath(bad)).toBe("");
    }
  });
});
