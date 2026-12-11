// Request helpers shared by the proxy, routes and pages. Pure functions.
import { describe, expect, it } from "vitest";

import { customerSessionCookies, safeReturnPath, signingSecret } from "../src/request-helpers";

const SECRET = "s".repeat(40);

describe("customerSessionCookies", () => {
  it("names the current sign-in's cookies only", () => {
    expect(customerSessionCookies("better-auth")).toEqual([
      "__Secure-igs-c.session_token",
      "igs-c.session_token",
    ]);
    expect(customerSessionCookies("app-auth")).toEqual(["__Host-igs-c.sid", "igs-c.sid"]);
  });
});

describe("safeReturnPath", () => {
  it("keeps the storefront URL asked for, query and percent-encoding included", () => {
    for (const ok of [
      "/",
      "/nl",
      "/fr/p/1234567",
      "/de/c/pijn-en-koorts/",
      "/en/search",
      "/fr/search?q=aspirine&page=2",
      "/nl/c/%73hoes",
      "/nl/search?q=cr%C3%A8me",
    ]) {
      expect(safeReturnPath(ok), ok).toBe(ok);
    }
  });

  it("refuses anything that could leave the site or resolve elsewhere than checked", () => {
    for (const bad of [
      null,
      undefined,
      "",
      "nl",
      "//evil.example",
      "/\\evil.example",
      "/%5Cevil.example",
      "https://evil.example/",
      "/nl#x",
      "/nl?q=a b",
      "/nl/../x",
      "/./nl",
      "/nl/%2e%2e/x",
      "/nl/%2F%2Fevil",
      "/nl/%zz",
      "/nl//x",
      `/${"a".repeat(600)}`,
    ]) {
      expect(safeReturnPath(bad), String(bad)).toBe("/");
    }
  });
});

describe("signingSecret", () => {
  it("fails closed without a usable AUTH_SECRET", () => {
    expect(signingSecret({ AUTH_SECRET: SECRET })).toBe(SECRET);
    expect(signingSecret({ AUTH_SECRET: "short" })).toBeNull();
    expect(signingSecret({})).toBeNull();
  });
});
