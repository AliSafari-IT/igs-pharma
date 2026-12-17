// Customer sign-in with @asafarim/app-auth (CUSTOMER_AUTH_MODE=app-auth) on real Postgres, as the
// runtime roles: the migrate entry's install (schema, package migrations, grants, the copy of the
// customers with their own ids), then the storefront's installation as igs_app: an existing customer
// signs in with a code and keeps their id; a new registration is linked to a new identity row; an
// address that belongs to staff is never linked; the code mail goes through the outbox with the code.
import { randomUUID } from "node:crypto";

import { type SignInCodeMail, createCustomerAppAuth, isFreshSession } from "@igs/auth";
import { BACKFILL_CUSTOMERS_SQL, installCustomerAppAuth } from "@igs/auth/customer-install";
import { type RuntimeRoleDatabase, createRuntimeRoleDatabase } from "@igs/db/testing";
import { type Actor, getKernelRuntime, isDomainError, registerEvents } from "@igs/kernel";
import { configureKernelForTests } from "@igs/kernel/testing";
import { createAuditPort, registerAuditAction } from "@igs/module-audit";
import {
  CustomerRegistered,
  MailRequested,
  type MailToSend,
  customerLinkState,
  deliverMail,
  ensureRbacCatalogue,
  linkAppAuthCustomer,
  loadActor,
  registerAuditActions as registerIdentityAudit,
  requestSignInCode,
} from "@igs/module-identity";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

registerIdentityAudit(registerAuditAction);
registerEvents(MailRequested, CustomerRegistered);

/** The kernel as the storefront's composition root sets it up, on igs_app, on today's clock. */
async function kernel() {
  const runtime = configureKernelForTests({ db: app.db, audit: createAuditPort() });
  runtime.clock.set(new Date());
  await ensureRbacCatalogue(app.db);
}

const ORIGIN = "https://shop.igs.test";
const SECRET = "customer-app-auth-test-secret-0123456789";
const AUTH_HOOK: Actor = { type: "system", id: "app-auth", roles: ["system_auth"] };

let db: RuntimeRoleDatabase;
let admin: postgres.Sql;
let app: { sql: postgres.Sql; db: ReturnType<typeof drizzle> };
const mails: SignInCodeMail[] = [];
const deferred: Promise<void>[] = [];

const existingId = randomUUID();
const existingEmail = `Existing.${randomUUID().slice(0, 8)}@Example.test`;
const staffEmail = `staff.${randomUUID().slice(0, 8)}@example.test`;

beforeAll(async () => {
  db = await createRuntimeRoleDatabase();
  await db.migrate();
  admin = postgres(db.adminUrl, { max: 2, onnotice: () => {} });
  // a customer from the password sign-in, never confirmed, and a staff member
  await admin`INSERT INTO identity.users (id, name, email, email_verified, kind)
    VALUES (${existingId}, 'An', ${existingEmail}, false, 'customer'),
           (${randomUUID()}, 'Staff', ${staffEmail}, true, 'staff')`;
  const sql = postgres(db.appUrl, { max: 4, onnotice: () => {} });
  app = { sql, db: drizzle(sql) };
}, 180_000);
afterAll(async () => {
  await app?.sql.end({ timeout: 5 });
  await admin?.end({ timeout: 5 });
  await db?.drop();
});

const settle = async () => {
  while (deferred.length) await deferred.shift();
};

/** A browser on the storefront origin, one cookie jar. */
function browser(auth: ReturnType<typeof createCustomerAppAuth>) {
  const jar = new Map<string, string>();
  const call = async (route: string, body?: unknown) => {
    const response = await auth.handle(
      new Request(`${ORIGIN}/api/auth${route}`, {
        method: body === undefined ? "GET" : "POST",
        headers: {
          origin: ORIGIN,
          "content-type": "application/json",
          "x-forwarded-for": "203.0.113.9",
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

describe("the migrate entry's customer_auth install", () => {
  it("creates the schema and the package tables, grants them, and copies the customers with their ids", async () => {
    const first = await installCustomerAppAuth({
      connectionString: db.adminUrl,
      ssl: false,
      mode: "app-auth",
    });
    expect(first).toEqual({ migrations: [1, 2, 3], copied: 1 });
    // idempotent: every deploy runs it
    expect(
      await installCustomerAppAuth({ connectionString: db.adminUrl, ssl: false, mode: "app-auth" }),
    ).toEqual({ migrations: [], copied: 0 });
    const [copied] = await admin<{ id: string; email: string; disabled: boolean }[]>`
      SELECT id, email, disabled_at IS NOT NULL AS disabled FROM customer_auth.app_auth_users`;
    expect(copied).toEqual({ id: existingId, email: existingEmail.toLowerCase(), disabled: false });
    // staff are never copied
    expect(BACKFILL_CUSTOMERS_SQL).toContain("u.kind = 'customer'");
  });

  it("better-auth mode installs the tables but copies nobody", async () => {
    expect(
      await installCustomerAppAuth({
        connectionString: db.adminUrl,
        ssl: false,
        mode: "better-auth",
      }),
    ).toEqual({ migrations: [], copied: null });
  });

  it("igs_app reads and writes the tables, never the package's migration bookkeeping or DDL", async () => {
    const [can] = await admin<{ users: boolean; migrations: boolean; create: boolean }[]>`
      SELECT has_table_privilege('igs_app', 'customer_auth.app_auth_users', 'INSERT,UPDATE,DELETE') AS users,
             has_table_privilege('igs_app', 'customer_auth.app_auth_migrations', 'SELECT') AS migrations,
             has_schema_privilege('igs_app', 'customer_auth', 'CREATE') AS create`;
    expect(can).toEqual({ users: true, migrations: false, create: false });
  });
});

describe("the storefront's installation, as igs_app", () => {
  const auth = () =>
    createCustomerAppAuth({
      connection: { connectionString: db.appUrl, ssl: false },
      origin: ORIGIN,
      secret: SECRET,
      requestSignInCode: async (mail) => void mails.push(mail),
      defer: (work) => void deferred.push(work),
    });

  it("an existing customer signs in with a code and keeps their id; the link confirms the address", async () => {
    const storefront = auth();
    const b = browser(storefront);
    mails.length = 0;
    expect(
      (await b.call("/email/start", { email: existingEmail, intent: "signin", locale: "fr" }))
        .status,
    ).toBe(202);
    expect(mails).toEqual([
      expect.objectContaining({ to: existingEmail.toLowerCase(), kind: "signin", locale: "fr" }),
    ]);
    const signedIn = await b.call("/email/verify", {
      code: mails[0]?.code,
      returnTo: "/fr/account",
    });
    expect(signedIn.status).toBe(200);
    expect(signedIn.body).toMatchObject({ created: false, user: { id: existingId } });
    expect([...b.jar.keys()]).toContain("__Host-igs-c.sid");

    const user = await storefront.userFromToken(b.jar.get("__Host-igs-c.sid"));
    expect(user).toMatchObject({ id: existingId, fresh: true });
    expect(isFreshSession({ signedInAt: null, fresh: user?.fresh ?? false })).toBe(true);

    await kernel();
    expect(await customerLinkState(app.db, existingId)).toEqual({
      kind: "customer",
      emailVerified: false,
    });
    expect(
      await linkAppAuthCustomer(
        { userId: existingId, email: existingEmail.toLowerCase() },
        AUTH_HOOK,
      ),
    ).toEqual({ outcome: "confirmed" });
    expect(
      await linkAppAuthCustomer(
        { userId: existingId, email: existingEmail.toLowerCase() },
        AUTH_HOOK,
      ),
    ).toEqual({ outcome: "existing" });
  });

  it("a new registration gets a new identity row: an active, confirmed customer with the customer role", async () => {
    const b = browser(auth());
    const email = `new.${randomUUID().slice(0, 8)}@example.test`;
    mails.length = 0;
    await b.call("/email/start", { email, intent: "register", locale: "nl" });
    expect(mails[0]).toMatchObject({ kind: "register", locale: "nl" });
    const registered = await b.call("/email/verify", { code: mails[0]?.code });
    expect(registered.body).toMatchObject({ created: true });
    const userId = (registered.body.user as { id: string }).id;

    await kernel();
    expect(await customerLinkState(app.db, userId)).toBeNull();
    expect(await linkAppAuthCustomer({ userId, email, locale: "nl" }, AUTH_HOOK)).toEqual({
      outcome: "created",
    });
    const actor = await loadActor(app.db, userId);
    expect(actor).toMatchObject({ id: userId, kind: "customer", roles: ["customer"] });
    expect(actor?.profile.email).toBe(email);
    // igs-pharma#298: the new account asks for the welcome mail, the id only
    const outbox = await admin<{ payload: string }[]>`
      SELECT payload::text FROM system.outbox WHERE topic = 'identity.customer.registered'`;
    expect(outbox.some((row) => row.payload.includes(userId))).toBe(true);
    expect(outbox.some((row) => row.payload.includes(email))).toBe(false);
  });

  it("an address that belongs to staff is never linked to a customer account", async () => {
    const b = browser(auth());
    mails.length = 0;
    await b.call("/email/start", { email: staffEmail, intent: "register" });
    const registered = await b.call("/email/verify", { code: mails[0]?.code });
    const userId = (registered.body.user as { id: string }).id;

    await kernel();
    const refused = await linkAppAuthCustomer({ userId, email: staffEmail }, AUTH_HOOK).catch(
      (error: unknown) => error,
    );
    expect(isDomainError(refused) && refused.code).toBe("identity.customer_email_taken");
    expect(await customerLinkState(app.db, userId)).toBeNull();
  });
});

describe("the sign-in code mail", () => {
  it("leaves through the outbox with its code, which the worker sends and then deletes", async () => {
    await kernel();
    const email = `code.${randomUUID().slice(0, 8)}@example.test`;
    const { tokenRef } = await requestSignInCode(
      { toEmail: email, locale: "de", kind: "register", code: "004211" },
      AUTH_HOOK,
    );
    const outbox = await admin<{ payload: string }[]>`
      SELECT payload::text FROM system.outbox WHERE topic = 'identity.mail.requested'`;
    // the event carries the row id, never the address or the code
    expect(outbox.some((row) => row.payload.includes(tokenRef))).toBe(true);
    expect(
      outbox.some((row) => row.payload.includes("004211") || row.payload.includes(email)),
    ).toBe(false);
    const sent: MailToSend[] = [];
    expect(await deliverMail(tokenRef, async (m) => void sent.push(m), getKernelRuntime())).toBe(
      "sent",
    );
    expect(sent).toEqual([
      expect.objectContaining({
        to: email,
        locale: "de",
        template: "register_code",
        code: "004211",
      }),
    ]);
    expect(await deliverMail(tokenRef, async (m) => void sent.push(m), getKernelRuntime())).toBe(
      "skipped",
    );
  });
});
