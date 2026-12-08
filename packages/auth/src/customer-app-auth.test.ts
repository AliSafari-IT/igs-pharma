// resolveCustomerSession with CUSTOMER_AUTH_MODE=app-auth: what it decides from app-auth's session and
// the identity row (the database and the package are stubbed; the real-Postgres run of the same path
// is apps/worker/test/customer-app-auth.test.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { LinkCustomer } from "./index";

const getDb = vi.fn(() => ({}));
vi.mock("@igs/db/client", () => ({ getDb }));

const userFromToken = vi.fn();
const appAuth = {
  userFromToken,
  handle: vi.fn(),
  cookieNames: { session: "__Host-igs-c.sid", pending: "p", challenge: "c" },
};
vi.mock("@asafarim/app-auth/server", () => ({ createAppAuth: vi.fn(() => appAuth) }));

const customerLinkState = vi.fn();
const loadActor = vi.fn();
vi.mock("@igs/module-identity", async (original) => ({
  ...(await original<typeof import("@igs/module-identity")>()),
  customerLinkState,
  loadActor,
  ensureRbacCatalogue: vi.fn(async () => {}),
}));

const ENV = {
  DATABASE_URL: "postgres://u:p@localhost:5432/db",
  AUTH_SECRET: "a".repeat(32),
  AUTH_URL: "http://localhost:3001",
  STOREFRONT_URL: "http://localhost:3000",
  CUSTOMER_AUTH_MODE: "app-auth",
  CUSTOMER_AUTH_SECRET: "c".repeat(32),
} as const;
const saved = new Map<string, string | undefined>();
const TOKEN = "A".repeat(43);
const USER = { id: "0190a000-0000-7000-8000-000000000001", email: "an@example.test", fresh: true };
const customerActor = { type: "user", id: USER.id, kind: "customer", roles: ["customer"] };

beforeEach(() => {
  for (const [key, value] of Object.entries(ENV)) {
    saved.set(key, process.env[key]);
    process.env[key] = value;
  }
});
afterEach(() => {
  for (const [key, value] of saved) {
    if (value === undefined) Reflect.deleteProperty(process.env, key);
    else process.env[key] = value;
  }
  vi.resetModules();
  vi.clearAllMocks();
});

const headers = (cookie?: string) => new Headers(cookie ? { cookie } : {});

async function setUp(link: LinkCustomer = vi.fn<LinkCustomer>(async () => "created")) {
  const mod = await import("./index");
  const onEmailVerified = vi.fn(async () => {});
  mod.configureCustomerAuth({
    requestMail: async () => {},
    onEmailVerified,
    requestSignInCode: async () => {},
    linkCustomer: link,
  });
  return { mod, link, onEmailVerified };
}

describe("resolveCustomerSession (CUSTOMER_AUTH_MODE=app-auth)", () => {
  it("no session cookie: null, without asking app-auth or the database", async () => {
    const { mod } = await setUp();
    expect(await mod.resolveCustomerSession(headers("other=1"))).toBeNull();
    expect(userFromToken).not.toHaveBeenCalled();
    expect(getDb).not.toHaveBeenCalled();
  }, 90_000);

  it("an existing, confirmed customer: the actor from identity, fresh from app-auth, no link", async () => {
    const { mod, link } = await setUp();
    userFromToken.mockResolvedValue(USER);
    customerLinkState.mockResolvedValue({ kind: "customer", emailVerified: true });
    loadActor.mockResolvedValue(customerActor);
    const session = await mod.resolveCustomerSession(headers(`__Host-igs-c.sid=${TOKEN}`));
    expect(session).toMatchObject({ actor: customerActor, signedInAt: null, fresh: true });
    expect(session?.sessionId).toMatch(/^[0-9a-f]{64}$/);
    expect(session?.sessionId).not.toContain(TOKEN);
    expect(link).not.toHaveBeenCalled();
    expect(loadActor).toHaveBeenCalledWith(expect.anything(), USER.id);
  });

  it("a new account is linked first, and its confirmed address redeems an invitation", async () => {
    const { mod, link, onEmailVerified } = await setUp();
    userFromToken.mockResolvedValue(USER);
    customerLinkState.mockResolvedValue(null);
    loadActor.mockResolvedValue(customerActor);
    expect(await mod.resolveCustomerSession(headers(`__Host-igs-c.sid=${TOKEN}`))).not.toBeNull();
    expect(link).toHaveBeenCalledWith({ userId: USER.id, email: USER.email });
    expect(onEmailVerified).toHaveBeenCalledWith({ userId: USER.id });
  });

  it("a refused link (the address is another account's) or a staff row: no session", async () => {
    const refused = await setUp(vi.fn<LinkCustomer>(async () => "refused"));
    userFromToken.mockResolvedValue(USER);
    customerLinkState.mockResolvedValue(null);
    expect(
      await refused.mod.resolveCustomerSession(headers(`__Host-igs-c.sid=${TOKEN}`)),
    ).toBeNull();
    expect(refused.onEmailVerified).not.toHaveBeenCalled();
    expect(loadActor).not.toHaveBeenCalled();

    customerLinkState.mockResolvedValue({ kind: "staff", emailVerified: true });
    expect(
      await refused.mod.resolveCustomerSession(headers(`__Host-igs-c.sid=${TOKEN}`)),
    ).toBeNull();
    expect(loadActor).not.toHaveBeenCalled();
  });

  it("a suspended or deleted customer (no actor) and an ended app-auth session: no session", async () => {
    const { mod } = await setUp();
    userFromToken.mockResolvedValue(USER);
    customerLinkState.mockResolvedValue({ kind: "customer", emailVerified: true });
    loadActor.mockResolvedValue(null);
    expect(await mod.resolveCustomerSession(headers(`__Host-igs-c.sid=${TOKEN}`))).toBeNull();
    userFromToken.mockResolvedValue(null);
    expect(await mod.resolveCustomerSession(headers(`__Host-igs-c.sid=${TOKEN}`))).toBeNull();
  });

  it("refuses to start without its secret, or with AUTH_SECRET as its secret", async () => {
    process.env.CUSTOMER_AUTH_SECRET = ENV.AUTH_SECRET;
    const { mod } = await setUp();
    expect(() => mod.getCustomerAppAuth()).toThrow(/must differ from AUTH_SECRET/);
    vi.resetModules();
    Reflect.deleteProperty(process.env, "CUSTOMER_AUTH_SECRET");
    const again = await setUp();
    expect(() => again.mod.getCustomerAppAuth()).toThrow(/CUSTOMER_AUTH_SECRET is not set/);
  });
});
