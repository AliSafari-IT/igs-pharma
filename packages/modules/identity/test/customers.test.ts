// The back-office Customers pages (igs-pharma#279) against real Postgres, with the RBAC catalogue loaded
// from the database and the real audit port: the list (customers only, never staff or erased ones;
// search, status filter, pagination), the audited detail view, suspend / reactivate (effective and
// audited, fresh passkey check) and the sign-in mail (one per gap), and who may do what.
import { type IsolatedDatabase, createIsolatedDatabase } from "@igs/db/testing";
import { type Actor, isDomainError, registerEvents } from "@igs/kernel";
import { type KernelTestHandles, actors, configureKernelForTests } from "@igs/kernel/testing";
import { createAuditPort, registerAuditAction } from "@igs/module-audit";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  CUSTOMER_SIGN_IN_MAIL_GAP_MS,
  FRESH_MFA_MS,
  MailRequested,
  listCustomers,
  loadActor,
  loadRbacCatalogue,
  reactivateCustomer,
  registerAuditActions,
  sendCustomerSignInMail,
  suspendCustomer,
  viewCustomer,
} from "../src";
import { mailTokens, sessions, userRoles, users } from "../src/schema";

let iso: IsolatedDatabase;
let kernel: KernelTestHandles;
// the audit trail only has partitions from the current UTC month on: the clock follows the real month
const month = new Date();
const NOW = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), 2, 12));
const at = (ms: number) => new Date(NOW.getTime() + ms);
let current = NOW;
const setNow = (date: Date) => {
  current = date;
  kernel.clock.set(date);
};
const LINK = "https://shop.example.test/nl/account/sign-in";

beforeAll(async () => {
  iso = await createIsolatedDatabase();
  await loadRbacCatalogue(iso.db);
  registerAuditActions(registerAuditAction);
});
afterAll(async () => {
  await iso?.drop();
});
beforeEach(() => {
  kernel = configureKernelForTests({ db: iso.db, audit: createAuditPort() });
  setNow(NOW);
  registerEvents(MailRequested);
});

// every test makes its own people under a marker of its own, and searches by it
const marker = () => `m${crypto.randomUUID().slice(0, 8)}`;

async function createUser(
  kind: "customer" | "staff",
  fields: {
    name?: string;
    email?: string;
    status?: "active" | "suspended" | "deleted";
    createdAt?: Date;
  } = {},
) {
  const [user] = await iso.db
    .insert(users)
    .values({
      name: fields.name ?? "An Peeters",
      email: fields.email ?? `${crypto.randomUUID()}@example.test`,
      kind,
      status: fields.status ?? "active",
      emailVerified: true,
      locale: "fr",
      ...(fields.createdAt ? { createdAt: fields.createdAt } : {}),
    })
    .returning({ id: users.id });
  if (!user) throw new Error("insert failed");
  if (kind === "customer")
    await iso.db.insert(userRoles).values({ userId: user.id, roleKey: "customer" });
  return user.id;
}

/** A staff member with `role` whose passkey check is `checkedAgo` old (fresh by default). */
async function staff(role: string, checkedAgo = 0): Promise<Actor> {
  const id = await createUser("staff");
  await iso.db.insert(userRoles).values({ userId: id, roleKey: role });
  const checkedAt = new Date(current.getTime() - checkedAgo);
  return actors.user({
    id,
    roles: [role],
    kind: "staff",
    mfaVerifiedAt: checkedAt,
    passkeyCheckedAt: checkedAt,
  });
}

const codeOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    if (isDomainError(error)) return error.code;
    throw error;
  }
  return "ok";
};

const auditOf = (entityId: string) =>
  iso.sql<{ action: string; actor_id: string; data: Record<string, unknown> }[]>`
    SELECT action, actor_id, data FROM audit.events WHERE entity_id = ${entityId} ORDER BY seq`;

const statusOf = async (userId: string) => {
  const [row] = await iso.db
    .select({ status: users.status })
    .from(users)
    .where(eq(users.id, userId));
  return row?.status;
};

describe("the list", () => {
  it("lists customers only: never staff, never an erased customer", async () => {
    const m = marker();
    const owner = await staff("owner");
    const active = await createUser("customer", { name: `${m} Active` });
    const suspended = await createUser("customer", { name: `${m} Suspended`, status: "suspended" });
    await createUser("customer", { name: `${m} Erased`, status: "deleted" });
    await createUser("staff", { name: `${m} Staff` });
    const page = await listCustomers({ q: m }, owner);
    expect(page.items.map((c) => c.id).sort()).toEqual([active, suspended].sort());
    expect(page.total).toBe(2);
  });

  it("searches name or address (any case, wildcards are literal), filters by status", async () => {
    const m = marker();
    const owner = await staff("owner");
    const byName = await createUser("customer", { name: `Jan ${m.toUpperCase()}` });
    const byEmail = await createUser("customer", { email: `${m}@shop.example.test` });
    const off = await createUser("customer", { name: `${m} Off`, status: "suspended" });
    expect((await listCustomers({ q: m }, owner)).items.map((c) => c.id).sort()).toEqual(
      [byName, byEmail, off].sort(),
    );
    expect(
      (await listCustomers({ q: m, status: "suspended" }, owner)).items.map((c) => c.id),
    ).toEqual([off]);
    // `%` matches nothing but a percent sign
    expect((await listCustomers({ q: `${m}%` }, owner)).total).toBe(0);
  });

  it("adds customers found by order number (`alsoIds`), but never a staff id", async () => {
    const m = marker();
    const owner = await staff("owner");
    const buyer = await createUser("customer", { name: "Someone Else" });
    const member = await createUser("staff");
    const page = await listCustomers({ q: m, alsoIds: [buyer, member] }, owner);
    expect(page.items.map((c) => c.id)).toEqual([buyer]);
  });

  it("pages in the database, newest first, with the last sign-in on record", async () => {
    const m = marker();
    const owner = await staff("owner");
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) {
      ids.push(await createUser("customer", { name: `${m} ${i}`, createdAt: at(i * 1000) }));
    }
    await iso.db.insert(sessions).values({
      id: crypto.randomUUID(),
      userId: ids[4] as string,
      token: crypto.randomUUID(),
      expiresAt: at(86_400_000),
      createdAt: at(60_000),
      updatedAt: at(60_000),
    });
    const first = await listCustomers({ q: m, pageSize: 2 }, owner);
    expect(first.total).toBe(5);
    expect(first.items.map((c) => c.id)).toEqual([ids[4], ids[3]]);
    expect(first.items[0]?.lastSignInAt).toEqual(at(60_000));
    expect(first.items[1]?.lastSignInAt).toBeNull();
    const last = await listCustomers({ q: m, pageSize: 2, page: 3 }, owner);
    expect(last.items.map((c) => c.id)).toEqual([ids[0]]);
  });

  it("is for the owner and the pharmacists only: an assistant is refused", async () => {
    for (const role of ["owner", "pharmacist_titular", "pharmacist"]) {
      expect(await codeOf(listCustomers({}, await staff(role))), role).toBe("ok");
    }
    for (const role of ["pharmacy_assistant", "customer_service", "content_editor"]) {
      expect(await codeOf(listCustomers({}, await staff(role))), role).toBe("kernel.forbidden");
    }
  });
});

describe("the detail view", () => {
  it("returns the account and writes an audit entry: who looked at whom, ids only", async () => {
    const pharmacist = await staff("pharmacist");
    const id = await createUser("customer", { name: "Marie Dubois" });
    const detail = await viewCustomer({ userId: id }, pharmacist);
    expect(detail).toMatchObject({ id, name: "Marie Dubois", locale: "fr", status: "active" });
    const trail = await auditOf(id);
    expect(trail).toEqual([
      { action: "identity.customer.viewed", actor_id: pharmacist.id, data: { userId: id } },
    ]);
  });

  it("never opens a staff account or an erased customer", async () => {
    const owner = await staff("owner");
    const member = await createUser("staff");
    const erased = await createUser("customer", { status: "deleted" });
    expect(await codeOf(viewCustomer({ userId: member }, owner))).toBe(
      "identity.customer_not_found",
    );
    expect(await codeOf(viewCustomer({ userId: erased }, owner))).toBe(
      "identity.customer_not_found",
    );
  });

  it("refuses an assistant", async () => {
    const id = await createUser("customer");
    expect(await codeOf(viewCustomer({ userId: id }, await staff("pharmacy_assistant")))).toBe(
      "kernel.forbidden",
    );
  });
});

describe("suspend and reactivate", () => {
  it("suspends (signed out, refused by loadActor), reactivates, audits both", async () => {
    const owner = await staff("owner");
    const id = await createUser("customer");
    await iso.db.insert(sessions).values({
      id: crypto.randomUUID(),
      userId: id,
      token: crypto.randomUUID(),
      expiresAt: at(86_400_000),
    });
    await suspendCustomer({ userId: id }, owner);
    expect(await statusOf(id)).toBe("suspended");
    expect(await iso.db.select().from(sessions).where(eq(sessions.userId, id))).toEqual([]);
    expect(await loadActor(iso.db, id)).toBeNull();
    expect(await codeOf(suspendCustomer({ userId: id }, owner))).toBe(
      "identity.invalid_status_transition",
    );
    await reactivateCustomer({ userId: id }, owner);
    expect(await statusOf(id)).toBe("active");
    expect((await loadActor(iso.db, id))?.kind).toBe("customer");
    expect((await auditOf(id)).map((e) => [e.action, e.data])).toEqual([
      ["identity.user.suspended", { userId: id }],
      ["identity.user.reactivated", { userId: id }],
    ]);
  });

  it("needs a passkey check from the last 10 minutes, and changes nothing without one", async () => {
    const stale = await staff("owner", FRESH_MFA_MS);
    const id = await createUser("customer");
    expect(await codeOf(suspendCustomer({ userId: id }, stale))).toBe(
      "identity.fresh_mfa_required",
    );
    expect(await statusOf(id)).toBe("active");
  });

  it("only the owner acts; never on a staff account or an erased customer", async () => {
    const id = await createUser("customer");
    for (const role of ["pharmacist_titular", "pharmacist", "pharmacy_assistant"]) {
      expect(await codeOf(suspendCustomer({ userId: id }, await staff(role))), role).toBe(
        "kernel.forbidden",
      );
    }
    const owner = await staff("owner");
    const member = await createUser("staff");
    const erased = await createUser("customer", { status: "deleted" });
    expect(await codeOf(suspendCustomer({ userId: member }, owner))).toBe(
      "identity.customer_not_found",
    );
    expect(await codeOf(reactivateCustomer({ userId: erased }, owner))).toBe(
      "identity.customer_not_found",
    );
    expect(await statusOf(member)).toBe("active");
    expect(await statusOf(erased)).toBe("deleted");
  });
});

describe("the sign-in mail", () => {
  it("queues one mail to the customer, audited; again only after the gap", async () => {
    const owner = await staff("owner");
    const id = await createUser("customer");
    await sendCustomerSignInMail({ userId: id, link: LINK }, owner);
    const mails = await iso.db.select().from(mailTokens).where(eq(mailTokens.userId, id));
    expect(mails).toEqual([
      expect.objectContaining({ template: "customer_sign_in", url: LINK, toEmail: null }),
    ]);
    expect((await auditOf(id)).map((e) => [e.action, e.data])).toEqual([
      ["identity.mail.requested", { userId: id, template: "customer_sign_in" }],
    ]);
    setNow(at(CUSTOMER_SIGN_IN_MAIL_GAP_MS - 1));
    expect(await codeOf(sendCustomerSignInMail({ userId: id, link: LINK }, owner))).toBe(
      "identity.customer_mail_sent_recently",
    );
    setNow(at(CUSTOMER_SIGN_IN_MAIL_GAP_MS));
    await sendCustomerSignInMail({ userId: id, link: LINK }, owner);
    expect(await iso.db.select().from(mailTokens).where(eq(mailTokens.userId, id))).toHaveLength(2);
  });

  it("not to a suspended customer, and not by a pharmacist", async () => {
    const owner = await staff("owner");
    const off = await createUser("customer", { status: "suspended" });
    expect(await codeOf(sendCustomerSignInMail({ userId: off, link: LINK }, owner))).toBe(
      "identity.customer_not_active",
    );
    const id = await createUser("customer");
    expect(
      await codeOf(sendCustomerSignInMail({ userId: id, link: LINK }, await staff("pharmacist"))),
    ).toBe("kernel.forbidden");
  });
});
