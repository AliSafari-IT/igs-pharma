// resolveSession with STAFF_AUTH_MODE=app-auth (#254): what it decides from app-auth's session and the
// identity row (the database and the package are stubbed; the real-Postgres run with a real passkey is
// apps/worker/test/staff-app-auth.test.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getDb = vi.fn(() => ({}));
vi.mock("@igs/db/client", () => ({ getDb }));

const userFromToken = vi.fn();
const enrolmentFromToken = vi.fn();
const createAppAuth = vi.fn((_config: Record<string, unknown>) => ({
  userFromToken,
  enrolmentFromToken,
  handle: vi.fn(),
  cookieNames: { session: "__Host-igs-s.sid", pending: "p", challenge: "c" },
}));
vi.mock("@asafarim/app-auth/server", () => ({ createAppAuth }));

const passkeyRows = vi.fn(async () => ({ rows: [{ user_id: USER.id, n: 2 }] }));
vi.mock("./staff-install", () => ({
  staffAuthPool: vi.fn(() => ({ query: passkeyRows, end: vi.fn() })),
}));

const userKind = vi.fn();
const loadActor = vi.fn();
vi.mock("@igs/module-identity", async (original) => ({
  ...(await original<typeof import("@igs/module-identity")>()),
  userKind,
  loadActor,
  ensureRbacCatalogue: vi.fn(async () => {}),
}));

const ENV = {
  DATABASE_URL: "postgres://u:p@localhost:5432/db",
  AUTH_SECRET: "a".repeat(32),
  AUTH_URL: "https://platform.igs.test",
  STAFF_AUTH_MODE: "app-auth",
  STAFF_AUTH_SECRET: "s".repeat(32),
  CUSTOMER_AUTH_SECRET: "c".repeat(32),
} as const;
const saved = new Map<string, string | undefined>();
const TOKEN = "A".repeat(43);
const CHECKED = Date.parse("2026-12-09T10:00:00Z");
const USER = {
  id: "0190a000-0000-7000-8000-000000000002",
  email: "staff@example.test",
  fresh: true,
  method: "passkey",
  passkeyCheckedAt: CHECKED,
};
const staffActor = {
  type: "user",
  id: USER.id,
  kind: "staff",
  roles: ["owner"],
  mfaVerified: true,
};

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

async function setUp() {
  const mod = await import("./index");
  mod.configureAuth({
    onSecurityEvent: vi.fn(async () => {}),
    requestStaffEnrolmentCode: vi.fn(async () => {}),
    onStaffPasskeyEvent: vi.fn(async () => {}),
  });
  return mod;
}

describe("staff sign-in with app-auth (STAFF_AUTH_MODE=app-auth)", () => {
  it("is passkey-only, invite-only, 8 h / 30 min, fresh = 10 minutes, on the platform origin", async () => {
    const mod = await setUp();
    mod.getStaffAppAuth();
    expect(createAppAuth).toHaveBeenCalledWith(
      expect.objectContaining({
        origin: "https://platform.igs.test",
        secret: ENV.STAFF_AUTH_SECRET,
        signIn: "passkey",
        allowSignup: false,
        cookiePrefix: "igs-s",
        session: { absoluteMinutes: 480, idleMinutes: 30, freshMinutes: 10 },
      }),
    );
  });

  it("no session cookie: no actor and no database work", async () => {
    const mod = await setUp();
    expect(await mod.resolveSession(headers(), { interactive: true })).toBeNull();
    expect(
      await mod.resolveSession(headers("better-auth.session_token=x.y"), { interactive: true }),
    ).toBeNull();
    expect(userFromToken).not.toHaveBeenCalled();
    expect(getDb).not.toHaveBeenCalled();
  });

  it("a staff passkey session is the verified actor with app-auth's passkey check; only activity touches", async () => {
    const mod = await setUp();
    userFromToken.mockResolvedValue(USER);
    userKind.mockResolvedValue("staff");
    loadActor.mockResolvedValue(staffActor);
    const cookie = `__Host-igs-s.sid=${TOKEN}`;
    expect(await mod.resolveSession(headers(cookie), { interactive: false })).toEqual({
      actor: staffActor,
    });
    expect(userFromToken).toHaveBeenLastCalledWith(TOKEN, { touch: false });
    expect(loadActor).toHaveBeenCalledWith(expect.anything(), USER.id, {
      appAuth: { passkeyCheckedAt: new Date(CHECKED), passkeys: 2 },
    });
    await mod.resolveSession(headers(cookie), { interactive: true });
    expect(userFromToken).toHaveBeenLastCalledWith(TOKEN, { touch: true });
  });

  it("a customer's id, a suspended staff member (no actor) or an ended session: no actor", async () => {
    const mod = await setUp();
    const cookie = `__Host-igs-s.sid=${TOKEN}`;
    userFromToken.mockResolvedValue(USER);
    userKind.mockResolvedValue("customer");
    expect(await mod.resolveSession(headers(cookie), { interactive: true })).toBeNull();
    expect(loadActor).not.toHaveBeenCalled();
    userKind.mockResolvedValue("staff");
    loadActor.mockResolvedValue(null);
    expect(await mod.resolveSession(headers(cookie), { interactive: true })).toBeNull();
    userFromToken.mockResolvedValue(null);
    expect(await mod.resolveSession(headers(cookie), { interactive: true })).toBeNull();
  });

  it("an enrolment session is no actor, only an enrolment", async () => {
    const mod = await setUp();
    const cookie = `__Host-igs-s.sid=${TOKEN}`;
    userFromToken.mockResolvedValue(null);
    enrolmentFromToken.mockResolvedValue({ id: USER.id, email: USER.email, expiresAt: CHECKED });
    userKind.mockResolvedValue("staff");
    expect(await mod.resolveSession(headers(cookie), { interactive: true })).toBeNull();
    expect(await mod.resolveStaffEnrolment(headers(cookie))).toEqual({
      userId: USER.id,
      email: USER.email,
      expiresAt: new Date(CHECKED),
    });
    expect(enrolmentFromToken).toHaveBeenCalledWith(TOKEN, { touch: false });
  });

  it("refuses to start without its secret, with another system's secret, or without its hooks", async () => {
    process.env.STAFF_AUTH_SECRET = ENV.CUSTOMER_AUTH_SECRET;
    await expect(setUp().then((mod) => mod.getStaffAppAuth())).rejects.toThrow(
      /must differ from AUTH_SECRET and CUSTOMER_AUTH_SECRET/,
    );
    vi.resetModules();
    process.env.STAFF_AUTH_SECRET = ENV.AUTH_SECRET;
    await expect(setUp().then((mod) => mod.getStaffAppAuth())).rejects.toThrow(/must differ/);
    vi.resetModules();
    Reflect.deleteProperty(process.env, "STAFF_AUTH_SECRET");
    await expect(setUp().then((mod) => mod.getStaffAppAuth())).rejects.toThrow(
      /STAFF_AUTH_SECRET is not set/,
    );
    vi.resetModules();
    process.env.STAFF_AUTH_SECRET = ENV.STAFF_AUTH_SECRET;
    const unhooked = await import("./index");
    unhooked.configureAuth({ onSecurityEvent: vi.fn(async () => {}) });
    expect(() => unhooked.getStaffAppAuth()).toThrow(/requestStaffEnrolmentCode/);
  });
});
