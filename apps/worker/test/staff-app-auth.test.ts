// Staff sign-in with @asafarim/app-auth (STAFF_AUTH_MODE=app-auth, #254) on real Postgres, as the runtime
// roles: the migrate entry's install (schema, package migrations, grants, the copy of the staff with
// their ids and, for staff copied in that run, their Better Auth passkeys), then the platform's
// installation as igs_app, passkey-only: a copied Better Auth passkey signs in through the real WebAuthn
// verification; the session is the kernel's verified, fresh actor; a staff member without a passkey
// gets an enrolment code (mail through the outbox) that can only add one; a reset or a removed passkey
// is never undone by a later deploy.
import { randomUUID } from "node:crypto";

import { type StaffPasskeyEvent, createStaffAppAuth } from "@igs/auth";
import {
  BACKFILL_STAFF_SQL,
  installStaffAppAuth,
  prepareStaffAppAuthAccount,
  staffAuthPool,
} from "@igs/auth/staff-install";
import { type RuntimeRoleDatabase, createRuntimeRoleDatabase } from "@igs/db/testing";
import { type Actor, getKernelRuntime, registerEvents } from "@igs/kernel";
import { configureKernelForTests } from "@igs/kernel/testing";
import { createAuditPort, registerAuditAction } from "@igs/module-audit";
import {
  MailRequested,
  type MailToSend,
  deliverMail,
  ensureRbacCatalogue,
  loadActor,
  recordSecurityEvent,
  registerAuditActions as registerIdentityAudit,
  requestSignInCode,
} from "@igs/module-identity";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { type SoftPasskey, softPasskey } from "./soft-passkey";

registerIdentityAudit(registerAuditAction);
registerEvents(MailRequested);

const ORIGIN = "https://platform.igs.test";
const SECRET = "staff-app-auth-test-secret-0123456789ab";
const SID = "__Host-igs-s.sid";
const AUTH_HOOK: Actor = { type: "system", id: "better-auth", roles: ["system_auth"] };

let db: RuntimeRoleDatabase;
let admin: postgres.Sql;
let app: { sql: postgres.Sql; db: ReturnType<typeof drizzle> };
let pool: ReturnType<typeof staffAuthPool>;
const mails: { to: string; code: string }[] = [];
const events: StaffPasskeyEvent[] = [];
const deferred: Promise<void>[] = [];

const tag = () => randomUUID().slice(0, 8);
const staff = { id: randomUUID(), email: `Owner.${tag()}@Example.test` };
const suspended = { id: randomUUID(), email: `suspended.${tag()}@example.test` };
const gone = { id: randomUUID(), email: `gone.${tag()}@example.test` };
const newcomer = { id: randomUUID(), email: `new.${tag()}@example.test` };
const customer = { id: randomUUID(), email: `customer.${tag()}@example.test` };
let key: SoftPasskey;

async function kernel() {
  const runtime = configureKernelForTests({ db: app.db, audit: createAuditPort() });
  runtime.clock.set(new Date());
  await ensureRbacCatalogue(app.db);
}

beforeAll(async () => {
  db = await createRuntimeRoleDatabase();
  await db.migrate();
  admin = postgres(db.adminUrl, { max: 2, onnotice: () => {} });
  await admin`INSERT INTO identity.users (id, name, email, email_verified, kind, status)
    VALUES (${staff.id}, 'Owner', ${staff.email}, true, 'staff', 'active'),
           (${suspended.id}, 'Away', ${suspended.email}, true, 'staff', 'suspended'),
           (${gone.id}, 'Gone', ${gone.email}, true, 'staff', 'deleted'),
           (${customer.id}, 'Customer', ${customer.email}, true, 'customer', 'active')`;
  // the owner's passkey as Better Auth stores it: base64 COSE key, comma-separated transports
  key = softPasskey(ORIGIN);
  await admin`INSERT INTO identity.passkeys
      (id, user_id, name, public_key, credential_id, counter, device_type, backed_up, transports, created_at)
    VALUES (${randomUUID()}, ${staff.id}, 'Counter PC', ${key.publicKey.toString("base64")},
            ${key.credentialId}, 0, 'multiDevice', true, 'internal,hybrid', now())`;
  const sql = postgres(db.appUrl, { max: 4, onnotice: () => {} });
  app = { sql, db: drizzle(sql) };
  pool = staffAuthPool({ connectionString: db.appUrl, ssl: false });
}, 180_000);
afterAll(async () => {
  await pool?.end();
  await app?.sql.end({ timeout: 5 });
  await admin?.end({ timeout: 5 });
  await db?.drop();
});

const settle = async () => {
  while (deferred.length) await deferred.shift();
};

const platform = () =>
  createStaffAppAuth({
    pool,
    origin: ORIGIN,
    secret: SECRET,
    requestEnrolmentCode: async (mail) => void mails.push(mail),
    onPasskeyEvent: async (event) => void events.push(event),
    defer: (work) => void deferred.push(work),
  });

/** A browser on the platform origin, one cookie jar. */
function browser(auth: ReturnType<typeof createStaffAppAuth>) {
  const jar = new Map<string, string>();
  const call = async (route: string, body?: unknown) => {
    const response = await auth.handle(
      new Request(`${ORIGIN}/api/auth${route}`, {
        method: body === undefined ? "GET" : "POST",
        headers: {
          origin: ORIGIN,
          "content-type": "application/json",
          "x-forwarded-for": "203.0.113.7",
          cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
    );
    await settle();
    for (const header of response.headers.getSetCookie()) {
      const [pair, ...attributes] = header.split(";");
      const [name, value] = (pair ?? "").split("=") as [string, string];
      if (attributes.some((a) => a.trim() === "Max-Age=0")) jar.delete(name);
      else jar.set(name, value);
    }
    return { status: response.status, body: (await response.json()) as Record<string, unknown> };
  };
  return { jar, call };
}

async function passkeySignIn(b: ReturnType<typeof browser>, passkey: SoftPasskey) {
  const options = await b.call("/passkey/login/options", {});
  return b.call("/passkey/login/verify", {
    response: passkey.assert(options.body.options as { challenge: string }),
  });
}

describe("the migrate entry's staff_auth install", () => {
  it("better-auth mode installs the tables but copies nobody", async () => {
    expect(
      await installStaffAppAuth({ connectionString: db.adminUrl, ssl: false, mode: "better-auth" }),
    ).toEqual({ migrations: [1, 2, 3], copied: null });
  });

  it("app-auth mode copies the staff that are not deleted, with their ids, and their passkeys", async () => {
    expect(
      await installStaffAppAuth({ connectionString: db.adminUrl, ssl: false, mode: "app-auth" }),
    ).toEqual({ migrations: [], copied: { users: 2, passkeys: 1 } });
    const users = await admin<{ id: string; email: string; disabled: boolean }[]>`
      SELECT id, email, disabled_at IS NOT NULL AS disabled FROM staff_auth.app_auth_users ORDER BY email`;
    expect(users).toEqual(
      [
        { id: staff.id, email: staff.email.toLowerCase(), disabled: false },
        { id: suspended.id, email: suspended.email, disabled: true },
      ].sort((a, b) => a.email.localeCompare(b.email)),
    );
    const [passkey] = await admin<
      {
        user_id: string;
        public_key: Buffer;
        transports: string[];
        device_type: string;
        name: string;
      }[]
    >`SELECT user_id, public_key, transports, device_type, name FROM staff_auth.app_auth_passkeys`;
    expect(passkey).toMatchObject({
      user_id: staff.id,
      transports: ["internal", "hybrid"],
      device_type: "multiDevice",
      name: "Counter PC",
    });
    expect(Buffer.from(passkey?.public_key ?? []).equals(key.publicKey)).toBe(true);
    // customers are never copied
    expect(BACKFILL_STAFF_SQL).toContain("u.kind = 'staff'");
  });

  it("is idempotent, and never brings back a passkey removed in staff_auth", async () => {
    const [{ id } = { id: "" }] = await admin<{ id: string }[]>`
      INSERT INTO staff_auth.app_auth_passkeys (user_id, credential_id, public_key, name, created_at)
      VALUES (${staff.id}, ${`spare-${tag()}-0123456789`}, '\\x00', 'Spare', now()) RETURNING id`;
    await admin`DELETE FROM staff_auth.app_auth_passkeys WHERE id = ${id}`;
    await admin`INSERT INTO identity.passkeys
        (id, user_id, name, public_key, credential_id, counter, device_type, backed_up, transports)
      VALUES (${randomUUID()}, ${staff.id}, 'Later', 'AAAA', ${`later-${tag()}-0123456789`}, 0,
              'singleDevice', false, '')`;
    expect(
      await installStaffAppAuth({ connectionString: db.adminUrl, ssl: false, mode: "app-auth" }),
    ).toEqual({ migrations: [], copied: { users: 0, passkeys: 0 } });
  });

  it("igs_app reads and writes the tables, never the package's migration bookkeeping or DDL", async () => {
    const [can] = await admin<{ users: boolean; migrations: boolean; create: boolean }[]>`
      SELECT has_table_privilege('igs_app', 'staff_auth.app_auth_users', 'INSERT,UPDATE,DELETE') AS users,
             has_table_privilege('igs_app', 'staff_auth.app_auth_migrations', 'SELECT') AS migrations,
             has_schema_privilege('igs_app', 'staff_auth', 'CREATE') AS create`;
    expect(can).toEqual({ users: true, migrations: false, create: false });
  });
});

describe("the platform's installation, passkey-only, as igs_app", () => {
  it("a passkey copied from Better Auth signs in; the session is a verified, fresh staff actor", async () => {
    const auth = platform();
    const b = browser(auth);
    const signedIn = await passkeySignIn(b, key);
    expect(signedIn.status).toBe(200);
    expect(signedIn.body).toMatchObject({ user: { id: staff.id } });
    const user = await auth.userFromToken(b.jar.get(SID), { touch: false });
    expect(user).toMatchObject({ id: staff.id, method: "passkey", fresh: true });

    await kernel();
    const actor = await loadActor(app.db, staff.id, {
      appAuth: { passkeyCheckedAt: new Date(user?.passkeyCheckedAt ?? 0), passkeys: 1 },
    });
    expect(actor).toMatchObject({ kind: "staff", mfaVerified: true });
    expect(actor?.passkeyCheckedAt?.getTime()).toBe(user?.passkeyCheckedAt);
    expect(actor?.profile.factors).toEqual({ passkeys: 1, totp: false });
  });

  it("no e-mail code for a staff member with a passkey, a suspended one, a customer or an unknown address", async () => {
    const b = browser(platform());
    mails.length = 0;
    for (const email of [
      staff.email,
      suspended.email,
      customer.email,
      `nobody.${tag()}@example.test`,
    ]) {
      const started = await b.call("/email/start", { email, intent: "signin" });
      expect(started.status).toBe(202);
    }
    expect(mails).toEqual([]);
  });

  it("a staff member without a passkey gets a code that can only add one, audited; then signs in with it", async () => {
    // the bootstrap CLI's half: the account exists in staff_auth, with the identity id
    await admin`INSERT INTO identity.users (id, name, email, email_verified, kind)
      VALUES (${newcomer.id}, 'New', ${newcomer.email}, true, 'staff')`;
    await prepareStaffAppAuthAccount(
      { connectionString: db.adminUrl, ssl: false },
      { userId: newcomer.id, email: newcomer.email, reset: false },
    );
    const auth = platform();
    const b = browser(auth);
    mails.length = 0;
    events.length = 0;
    await b.call("/email/start", { email: newcomer.email, intent: "signin" });
    expect(mails).toEqual([{ to: newcomer.email, code: expect.stringMatching(/^\d{6}$/) }]);
    const verified = await b.call("/email/verify", { code: mails[0]?.code, returnTo: "/" });
    expect(verified.body).toMatchObject({ enrolment: true, user: { id: newcomer.id } });
    // not signed in: the kernel never sees an actor for an enrolment session
    expect(await auth.userFromToken(b.jar.get(SID))).toBeNull();
    expect(await auth.enrolmentFromToken(b.jar.get(SID))).toMatchObject({ id: newcomer.id });
    expect((await b.call("/passkeys")).status).toBe(401);

    const theirs = softPasskey(ORIGIN);
    const options = await b.call("/passkey/register/options", {});
    const added = await b.call("/passkey/register/verify", {
      response: theirs.attest(options.body.options as { challenge: string }),
    });
    expect(added.status).toBe(200);
    expect(added.body).toMatchObject({ signInRequired: true });
    expect(events).toEqual([{ type: "mfa.enrolled", userId: newcomer.id, method: "passkey" }]);
    expect((await passkeySignIn(browser(auth), theirs)).status).toBe(200);
  });

  it("an added passkey whose audit fails is removed again", async () => {
    const other = { id: randomUUID(), email: `audit.${tag()}@example.test` };
    await prepareStaffAppAuthAccount(
      { connectionString: db.adminUrl, ssl: false },
      { userId: other.id, email: other.email, reset: false },
    );
    const auth = createStaffAppAuth({
      pool,
      origin: ORIGIN,
      secret: SECRET,
      requestEnrolmentCode: async (mail) => void mails.push(mail),
      onPasskeyEvent: async () => {
        throw new Error("audit down");
      },
      defer: (work) => void deferred.push(work),
    });
    const b = browser(auth);
    mails.length = 0;
    await b.call("/email/start", { email: other.email, intent: "signin" });
    await b.call("/email/verify", { code: mails[0]?.code });
    const options = await b.call("/passkey/register/options", {});
    const added = await b.call("/passkey/register/verify", {
      response: softPasskey(ORIGIN).attest(options.body.options as { challenge: string }),
    });
    expect(added.status).toBe(503);
    const [row] = await admin<{ n: number }[]>`
      SELECT count(*)::int AS n FROM staff_auth.app_auth_passkeys WHERE user_id = ${other.id}`;
    expect(row?.n).toBe(0);
  });

  it("a reset (bootstrap --reset-factors, or Reset sign-in) removes the passkeys and ends the sessions", async () => {
    const auth = platform();
    const b = browser(auth);
    expect((await passkeySignIn(b, key)).status).toBe(200);
    await prepareStaffAppAuthAccount(
      { connectionString: db.adminUrl, ssl: false },
      { userId: staff.id, email: staff.email, reset: true },
    );
    expect(await auth.userFromToken(b.jar.get(SID))).toBeNull();
    expect((await passkeySignIn(browser(auth), key)).status).not.toBe(200);
    // and a deploy does not bring the old passkeys back
    expect(
      await installStaffAppAuth({ connectionString: db.adminUrl, ssl: false, mode: "app-auth" }),
    ).toEqual({ migrations: [], copied: { users: 0, passkeys: 0 } });
    // they can now set up a new one with a code (later: this address asked for one a moment ago)
    mails.length = 0;
    const later = createStaffAppAuth({
      pool,
      origin: ORIGIN,
      secret: SECRET,
      requestEnrolmentCode: async (mail) => void mails.push(mail),
      onPasskeyEvent: async (event) => void events.push(event),
      defer: (work) => void deferred.push(work),
      now: () => Date.now() + 15 * 60_000,
    });
    await browser(later).call("/email/start", { email: staff.email, intent: "signin" });
    expect(mails).toHaveLength(1);
  });
});

describe("the audit and the mail", () => {
  it("records a passkey change app-auth makes as identity.mfa.enrolled / identity.mfa.removed", async () => {
    await kernel();
    await recordSecurityEvent(
      { userId: staff.id, type: "mfa.removed", method: "passkey" },
      AUTH_HOOK,
    );
    const rows = await admin<{ action: string }[]>`
      SELECT action FROM audit.events WHERE entity_id = ${staff.id} ORDER BY seq`;
    expect(rows.map((row) => row.action)).toContain("identity.mfa.removed");
  });

  it("the enrolment code leaves through the outbox as staff_enrol_code, which the worker sends", async () => {
    await kernel();
    const { tokenRef } = await requestSignInCode(
      { toEmail: newcomer.email, locale: "en", kind: "staff_enrol", code: "730041" },
      AUTH_HOOK,
    );
    const sent: MailToSend[] = [];
    expect(await deliverMail(tokenRef, async (m) => void sent.push(m), getKernelRuntime())).toBe(
      "sent",
    );
    expect(sent).toEqual([
      expect.objectContaining({ to: newcomer.email, template: "staff_enrol_code", code: "730041" }),
    ]);
  });
});
