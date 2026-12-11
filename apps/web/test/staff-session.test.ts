// A staff account signed in to the webshop: the route it is sent to, the sign-in page's message and
// the cookies cleared; and that the route is reachable while the shop is closed.
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

await vi.hoisted(async () => {
  const { AsyncLocalStorage } = await import("node:async_hooks");
  Object.assign(globalThis, { AsyncLocalStorage });
});

import proxy, { COMING_SOON_PATH } from "../src/proxy";
import {
  STAFF_SESSION_PATH,
  clearSessionCookies,
  showsStaffMessage,
  staffSignInPage,
} from "../src/staff-session";

describe("staff-session helpers", () => {
  it("lands on the sign-in page of the language, with the staff flag", () => {
    expect(staffSignInPage("fr")).toBe("/fr/account/sign-in?staff=1");
    expect(showsStaffMessage({ staff: "1" })).toBe(true);
    for (const value of [undefined, "0", "true", ["1"]]) {
      expect(showsStaffMessage({ staff: value })).toBe(false);
    }
  });

  it("clears each session cookie, Secure for the prefixed ones", () => {
    expect(clearSessionCookies(["__Host-igs-c.sid", "igs-c.sid"])).toEqual([
      "__Host-igs-c.sid=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure",
      "igs-c.sid=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax",
    ]);
  });
});

describe("the route while the shop is closed", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is reachable with customer accounts on, closed like the rest without them", async () => {
    vi.stubEnv("SITE_GATE", "coming-soon");
    vi.stubEnv("AUTH_SECRET", "s".repeat(40));
    vi.stubEnv("NEXT_PUBLIC_FEATURE_CUSTOMER_ACCOUNTS", "true");
    const call = () => proxy(new NextRequest(`http://0.0.0.0:3000${STAFF_SESSION_PATH}?locale=en`));
    const closed = (res: Response) =>
      res.headers.get("x-middleware-rewrite") === `http://0.0.0.0:3000${COMING_SOON_PATH}`;
    expect(closed(await call())).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_FEATURE_CUSTOMER_ACCOUNTS", "false");
    expect(closed(await call())).toBe(true);
  });
});
