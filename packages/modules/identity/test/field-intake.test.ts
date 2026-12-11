// Field intake against real Postgres, with the RBAC catalogue loaded from the database and the real
// audit port: inviting an address (the mail in the person's language, identifiers-only audit), the
// one-open-invitation rule, an existing account, a staff address, early access before launch,
// activation on a confirmed address, resend and cancel, the list and the purge.
import { type IsolatedDatabase, createIsolatedDatabase } from "@igs/db/testing";
import { type Actor, isDomainError, registerEvents } from "@igs/kernel";
import { type KernelTestHandles, actors, configureKernelForTests } from "@igs/kernel/testing";
import { createAuditPort, registerAuditAction } from "@igs/module-audit";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  FIELD_INTAKE_RESEND_GAP_MS,
  FIELD_INTAKE_RETENTION_MS,
  FIELD_INTAKE_WINDOW_DAYS,
  MailRequested,
  cancelFieldIntake,
  fieldIntakeState,
  issueEarlyAccessPass,
  listFieldIntakes,
  loadRbacCatalogue,
  purgeEndedFieldIntakes,
  redeemEarlyAccessInvitation,
  registerAuditActions,
  registerFieldIntake,
  resendFieldIntake,
} from "../src";
import { earlyAccessRequests, fieldIntakes, mailTokens, userRoles, users } from "../src/schema";

let iso: IsolatedDatabase;
let kernel: KernelTestHandles;
// the audit trail only has partitions from the current UTC month on: the clock follows the real month
const month = new Date();
const NOW = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), 2, 12));
const DAY = 24 * 60 * 60 * 1000;
const at = (ms: number) => new Date(NOW.getTime() + ms);
let current = NOW;
const setNow = (date: Date) => {
  current = date;
  kernel.clock.set(date);
};
const HOOK = actors.system({ id: "better-auth", roles: ["system_auth"] });
const LINK = "https://shop.example.test/fr/account/sign-up";
const EA_LINK = "https://shop.example.test/fr/early-access";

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

const address = () => `${crypto.randomUUID()}@example.test`;

async function createUser(
  kind: "customer" | "staff",
  fields: { email?: string; emailVerified?: boolean } = {},
) {
  const [user] = await iso.db
    .insert(users)
    .values({
      name: "An Peeters",
      email: fields.email ?? address(),
      kind,
      emailVerified: fields.emailVerified ?? true,
    })
    .returning({ id: users.id });
  if (!user) throw new Error("insert failed");
  return user.id;
}

async function customer(fields: Parameters<typeof createUser>[1] = {}): Promise<Actor> {
  const id = await createUser("customer", fields);
  await iso.db.insert(userRoles).values({ userId: id, roleKey: "customer" });
  return actors.user({ id, roles: ["customer"], kind: "customer" });
}

/** A staff member with `role` whose passkey check is `checkedAgo` old (fresh by default). */
async function staff(role: string, checkedAgo = 0, email?: string): Promise<Actor> {
  const id = await createUser("staff", email ? { email } : {});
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

const intake = async (id: string) => {
  const [row] = await iso.db.select().from(fieldIntakes).where(eq(fieldIntakes.id, id));
  if (!row) throw new Error("no intake");
  return row;
};
const purge = (now: Date) => iso.db.transaction((tx) => purgeEndedFieldIntakes(tx, now));
const mailsTo = (email: string) =>
  iso.db.select().from(mailTokens).where(eq(mailTokens.toEmail, email));
const auditOf = (entityId: string) =>
  iso.sql<{ action: string; data: Record<string, unknown> }[]>`
    SELECT action, data FROM audit.events WHERE entity_id = ${entityId} ORDER BY seq`;

describe("inviting an address with no account", () => {
  it("stores the invitation, queues one mail in the person's language, audits ids and flags only", async () => {
    const email = address();
    const assistant = await staff("pharmacy_assistant");
    const { intakeId, outcome } = await registerFieldIntake(
      { email: email.toUpperCase(), locale: "fr", note: "  Pickup Tuesday  ", link: LINK },
      assistant,
    );
    expect(outcome).toBe("invited");
    expect(await intake(intakeId)).toMatchObject({
      email,
      locale: "fr",
      note: "Pickup Tuesday",
      status: "invited",
      invitedBy: assistant.id,
      invitedAt: NOW,
      sendCount: 1,
      earlyAccess: false,
      userId: null,
      endedAt: null,
    });
    const mails = await mailsTo(email);
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ template: "customer_invited", locale: "fr", url: LINK });
    const audit = await auditOf(intakeId);
    expect(audit).toEqual([
      {
        action: "identity.field_intake.registered",
        data: { intakeId, outcome: "invited", earlyAccess: false, hasNote: true },
      },
    ]);
    expect(JSON.stringify(audit)).not.toContain(email);
    expect(JSON.stringify(audit)).not.toContain("Tuesday");
  });

  it("entering the same address again renews the open invitation (one per address)", async () => {
    const email = address();
    const first = await registerFieldIntake({ email, locale: "nl" }, await staff("pharmacist"));
    setNow(at(DAY));
    const again = await registerFieldIntake(
      { email: email.toUpperCase(), locale: "de" },
      await staff("customer_service"),
    );
    expect(again).toEqual({ intakeId: first.intakeId, outcome: "renewed", earlyAccessNow: false });
    expect(await intake(first.intakeId)).toMatchObject({
      locale: "de",
      sendCount: 2,
      invitedAt: at(DAY),
    });
    expect((await mailsTo(email)).map((m) => m.locale)).toEqual(["nl", "de"]);
  });

  it("entering the address again within the gap is refused, like Send again", async () => {
    const email = address();
    const someone = await staff("pharmacist");
    await registerFieldIntake({ email, locale: "nl" }, someone);
    setNow(at(60 * 1000));
    expect(await codeOf(registerFieldIntake({ email, locale: "nl" }, someone))).toBe(
      "identity.field_intake.sent_recently",
    );
    expect(await mailsTo(email)).toHaveLength(1);
    setNow(at(FIELD_INTAKE_RESEND_GAP_MS));
    expect((await registerFieldIntake({ email, locale: "nl" }, someone)).outcome).toBe("renewed");
  });

  it("every staff role may invite; a customer and bad input may not", async () => {
    for (const role of [
      "owner",
      "pharmacist_titular",
      "pharmacist",
      "pharmacy_assistant",
      "customer_service",
      "content_editor",
    ]) {
      expect(
        await codeOf(registerFieldIntake({ email: address(), locale: "nl" }, await staff(role))),
        role,
      ).toBe("ok");
    }
    expect(
      await codeOf(registerFieldIntake({ email: address(), locale: "nl" }, await customer())),
    ).toBe("kernel.forbidden");
    const someone = await staff("pharmacist");
    expect(
      await codeOf(registerFieldIntake({ email: "not an address", locale: "nl" }, someone)),
    ).toBe("kernel.validation_failed");
    expect(
      await codeOf(
        registerFieldIntake({ email: address(), locale: "nl", note: "x".repeat(201) }, someone),
      ),
    ).toBe("kernel.validation_failed");
  });
});

describe("an address that already has an account", () => {
  it("a customer's address: listed as existing, no mail, the address not kept", async () => {
    const email = address();
    const an = await customer({ email });
    const { intakeId, outcome } = await registerFieldIntake(
      { email, locale: "nl", link: LINK },
      await staff("pharmacy_assistant"),
    );
    expect(outcome).toBe("existing");
    expect(await intake(intakeId)).toMatchObject({
      status: "existing",
      email: null,
      userId: an.id,
      sendCount: 0,
      endedAt: NOW,
    });
    expect(await mailsTo(email)).toHaveLength(0);
    const list = await listFieldIntakes({}, await staff("pharmacist"));
    expect(list.items.find((item) => item.id === intakeId)).toMatchObject({
      state: "existing",
      email,
    });
  });

  it("a customer who has not confirmed the address: an open invitation, activated on confirmation", async () => {
    const email = address();
    const an = await customer({ email, emailVerified: false });
    const { intakeId, outcome } = await registerFieldIntake(
      { email, locale: "fr", link: LINK },
      await staff("pharmacist"),
    );
    expect(outcome).toBe("invited");
    expect(await intake(intakeId)).toMatchObject({ status: "invited", email, userId: null });
    expect((await mailsTo(email)).map((m) => m.template)).toEqual(["customer_invited"]);

    await iso.db.update(users).set({ emailVerified: true }).where(eq(users.id, an.id));
    await redeemEarlyAccessInvitation({ userId: an.id }, HOOK);
    expect(await intake(intakeId)).toMatchObject({
      status: "activated",
      email: null,
      userId: an.id,
    });
  });

  it("a staff address is refused", async () => {
    const email = address();
    await staff("pharmacist", 0, email);
    expect(
      await codeOf(registerFieldIntake({ email, locale: "nl" }, await staff("pharmacy_assistant"))),
    ).toBe("identity.field_intake.staff_address");
  });
});

describe("early access before launch", () => {
  it("an owner (fresh passkey) also opens the shop: the early-access invitation and its mail", async () => {
    const email = address();
    const { intakeId } = await registerFieldIntake(
      { email, locale: "en", earlyAccess: true, link: LINK, earlyAccessLink: EA_LINK },
      await staff("owner"),
    );
    expect((await intake(intakeId)).earlyAccess).toBe(true);
    const mails = await mailsTo(email);
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({
      template: "early_access_invited",
      url: EA_LINK,
      validUntil: at(30 * DAY),
    });
    const invitations = await iso.db
      .select()
      .from(earlyAccessRequests)
      .where(eq(earlyAccessRequests.invitedEmail, email));
    expect(invitations).toHaveLength(1);

    // they sign up and confirm: the intake is activated and the shop opens
    const an = await customer({ email, emailVerified: true });
    await redeemEarlyAccessInvitation({ userId: an.id }, HOOK);
    expect((await intake(intakeId)).status).toBe("activated");
    expect((await issueEarlyAccessPass({}, an)).granted).toBe(true);
  });

  it("a confirmed customer gets the shop now, and a longer grant they have is never shortened", async () => {
    const email = address();
    const an = await customer({ email });
    const owner = await staff("owner");
    const first = await registerFieldIntake(
      { email, locale: "nl", earlyAccess: true, earlyAccessLink: EA_LINK },
      owner,
    );
    expect(first).toMatchObject({ outcome: "existing", earlyAccessNow: true });
    const grant = () =>
      iso.db.select().from(earlyAccessRequests).where(eq(earlyAccessRequests.userId, an.id));
    expect((await grant())[0]?.expiresAt).toEqual(at(30 * DAY));

    // an owner extended it to 90 days on the early-access page; field intake keeps that
    await iso.db
      .update(earlyAccessRequests)
      .set({ expiresAt: at(90 * DAY) })
      .where(eq(earlyAccessRequests.userId, an.id));
    setNow(at(DAY));
    await registerFieldIntake({ email, locale: "nl", earlyAccess: true }, await staff("owner"));
    expect((await grant())[0]?.expiresAt).toEqual(at(90 * DAY));
    const approvals = (
      await iso.db.select().from(mailTokens).where(eq(mailTokens.userId, an.id))
    ).filter((m) => m.template === "early_access_approved");
    expect(approvals.at(-1)?.validUntil).toEqual(at(90 * DAY));
  });

  it("refused without the early-access permission, or without a fresh passkey: nothing stored", async () => {
    const email = address();
    expect(
      await codeOf(
        registerFieldIntake({ email, locale: "nl", earlyAccess: true }, await staff("pharmacist")),
      ),
    ).toBe("kernel.forbidden");
    expect(
      await codeOf(
        registerFieldIntake(
          { email, locale: "nl", earlyAccess: true },
          await staff("owner", 11 * 60 * 1000),
        ),
      ),
    ).toBe("identity.fresh_mfa_required");
    expect(
      await iso.db.select().from(fieldIntakes).where(eq(fieldIntakes.email, email)),
    ).toHaveLength(0);
    expect(await mailsTo(email)).toHaveLength(0);
  });
});

describe("activation", () => {
  it("a customer confirming the invited address activates it and forgets the address", async () => {
    const email = address();
    const { intakeId } = await registerFieldIntake(
      { email, locale: "nl" },
      await staff("pharmacist"),
    );
    // signed up, not confirmed yet: still open
    const an = await customer({ email: email.toUpperCase(), emailVerified: false });
    await redeemEarlyAccessInvitation({ userId: an.id }, HOOK);
    expect((await intake(intakeId)).status).toBe("invited");

    setNow(at(2 * DAY));
    await iso.db.update(users).set({ emailVerified: true }).where(eq(users.id, an.id));
    await redeemEarlyAccessInvitation({ userId: an.id }, HOOK);
    expect(await intake(intakeId)).toMatchObject({
      status: "activated",
      userId: an.id,
      email: null,
      endedAt: at(2 * DAY),
    });
    expect((await auditOf(intakeId)).map((e) => e.action)).toEqual([
      "identity.field_intake.registered",
      "identity.field_intake.activated",
    ]);
  });

  it("an invitation past its window reads as expired, and still activates on a late sign-up", async () => {
    const email = address();
    const { intakeId } = await registerFieldIntake(
      { email, locale: "nl" },
      await staff("pharmacist"),
    );
    setNow(at(FIELD_INTAKE_WINDOW_DAYS * DAY));
    const list = await listFieldIntakes({}, await staff("pharmacist"));
    expect(list.items.find((item) => item.id === intakeId)?.state).toBe("expired");
    expect(list.counts.expired).toBeGreaterThan(0);
    const an = await customer({ email });
    await redeemEarlyAccessInvitation({ userId: an.id }, HOOK);
    expect((await intake(intakeId)).status).toBe("activated");
  });
});

describe("send again and cancel", () => {
  it("send again: not within the gap, then the mail again and a fresh window", async () => {
    const email = address();
    const someone = await staff("pharmacy_assistant");
    const { intakeId } = await registerFieldIntake({ email, locale: "de" }, someone);
    expect(await codeOf(resendFieldIntake({ intakeId, link: LINK }, someone))).toBe(
      "identity.field_intake.sent_recently",
    );
    setNow(at(FIELD_INTAKE_RESEND_GAP_MS));
    await resendFieldIntake({ intakeId, link: LINK }, someone);
    expect(await intake(intakeId)).toMatchObject({
      sendCount: 2,
      invitedAt: at(FIELD_INTAKE_RESEND_GAP_MS),
    });
    const mails = await mailsTo(email);
    expect(mails.map((m) => [m.template, m.locale])).toEqual([
      ["customer_invited", "de"],
      ["customer_invited", "de"],
    ]);
  });

  it("cancel forgets the address; an ended intake can be neither resent nor cancelled", async () => {
    const someone = await staff("pharmacist");
    const email = address();
    const { intakeId } = await registerFieldIntake({ email, locale: "nl" }, someone);
    expect(await mailsTo(email)).toHaveLength(1);
    await cancelFieldIntake({ intakeId }, someone);
    // the invitation mail the worker has not sent yet is dropped with it
    expect(await mailsTo(email)).toHaveLength(0);
    expect(await intake(intakeId)).toMatchObject({
      status: "cancelled",
      email: null,
      endedAt: NOW,
    });
    expect(await codeOf(cancelFieldIntake({ intakeId }, someone))).toBe(
      "identity.field_intake.state_changed",
    );
    setNow(at(DAY));
    expect(await codeOf(resendFieldIntake({ intakeId }, someone))).toBe(
      "identity.field_intake.state_changed",
    );
    expect(await codeOf(cancelFieldIntake({ intakeId: crypto.randomUUID() }, someone))).toBe(
      "identity.field_intake.not_found",
    );
  });
});

describe("the list and the purge", () => {
  it("lists the newest first with who entered it, counts by state", async () => {
    await iso.db.delete(fieldIntakes);
    const someone = await staff("pharmacist");
    const older = await registerFieldIntake({ email: address(), locale: "nl" }, someone);
    setNow(at(60 * 1000));
    const newer = await registerFieldIntake(
      { email: address(), locale: "fr", note: "Phone" },
      someone,
    );
    const list = await listFieldIntakes({ limit: 2 }, someone);
    expect(list.items.map((item) => item.id)).toEqual([newer.intakeId, older.intakeId]);
    expect(list.items[0]).toMatchObject({
      state: "invited",
      note: "Phone",
      invitedBy: "An Peeters",
      expiresAt: new Date(at(60 * 1000).getTime() + FIELD_INTAKE_WINDOW_DAYS * DAY),
    });
    expect(list.total).toBe(2);
    expect(list.counts).toEqual({
      invited: 2,
      expired: 0,
      activated: 0,
      existing: 0,
      cancelled: 0,
    });
    expect(await codeOf(listFieldIntakes({}, await customer()))).toBe("kernel.forbidden");
  });

  it("filters by state before the limit: an old open invitation is never cut off", async () => {
    await iso.db.delete(fieldIntakes);
    const someone = await staff("pharmacist");
    const old = await registerFieldIntake({ email: address(), locale: "nl" }, someone);
    for (let i = 1; i <= 3; i++) {
      setNow(at(i * 60 * 1000));
      const { intakeId } = await registerFieldIntake({ email: address(), locale: "nl" }, someone);
      await cancelFieldIntake({ intakeId }, someone);
    }
    const all = await listFieldIntakes({ limit: 2 }, someone);
    expect(all.items.map((item) => item.id)).not.toContain(old.intakeId);
    const invited = await listFieldIntakes({ limit: 2, state: "invited" }, someone);
    expect(invited.items.map((item) => item.id)).toEqual([old.intakeId]);
    expect(invited.counts).toMatchObject({ invited: 1, cancelled: 3 });

    setNow(at((FIELD_INTAKE_WINDOW_DAYS + 1) * DAY));
    expect(
      (await listFieldIntakes({ state: "expired" }, someone)).items.map((item) => item.id),
    ).toEqual([old.intakeId]);
    // an empty page still has every count
    const none = await listFieldIntakes({ state: "invited" }, someone);
    expect(none.items).toHaveLength(0);
    expect(none.counts).toEqual({
      invited: 0,
      expired: 1,
      activated: 0,
      existing: 0,
      cancelled: 3,
    });
    expect(none.total).toBe(4);
  });

  it("purges ended intakes after 12 months and unanswered ones 12 months after their window", async () => {
    const someone = await staff("pharmacist");
    const ended = await registerFieldIntake({ email: address(), locale: "nl" }, someone);
    await cancelFieldIntake({ intakeId: ended.intakeId }, someone);
    const open = await registerFieldIntake({ email: address(), locale: "nl" }, someone);

    await purge(at(FIELD_INTAKE_RETENTION_MS - 1));
    expect(await codeOf(intake(ended.intakeId))).toBe("ok");
    await purge(at(FIELD_INTAKE_RETENTION_MS + 1));
    await expect(intake(ended.intakeId)).rejects.toThrow("no intake");
    expect(await codeOf(intake(open.intakeId))).toBe("ok");
    await purge(at(FIELD_INTAKE_RETENTION_MS + FIELD_INTAKE_WINDOW_DAYS * DAY + 1));
    await expect(intake(open.intakeId)).rejects.toThrow("no intake");
  });
});

describe("registering and confirming the same address at once", () => {
  it("a confirmation during a registration: the registration sees it and stores no open invitation", async () => {
    const email = address();
    const an = await customer({ email, emailVerified: false });
    // the confirmation's transaction holds the address lock (as the redeeming hook does) ...
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    let locked!: () => void;
    const lockTaken = new Promise<void>((resolve) => {
      locked = resolve;
    });
    const confirming = iso.db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtextextended(${`igs:field-intake:${email.toLowerCase()}`}, 0))`,
      );
      await tx.update(users).set({ emailVerified: true }).where(eq(users.id, an.id));
      locked();
      await held;
    });
    await lockTaken;
    // ... so the registration waits, then finds a confirmed customer
    const registering = registerFieldIntake({ email, locale: "nl" }, await staff("pharmacist"));
    await new Promise((resolve) => setTimeout(resolve, 100));
    release();
    await confirming;
    expect((await registering).outcome).toBe("existing");
    expect(
      await iso.db.select().from(fieldIntakes).where(eq(fieldIntakes.status, "invited")),
    ).toEqual(expect.not.arrayContaining([expect.objectContaining({ email })]));
  });
});

describe("fieldIntakeState", () => {
  it("an open invitation expires after the window; ended ones keep their status", () => {
    const invitedAt = NOW;
    expect(
      fieldIntakeState({ status: "invited", invitedAt }, at(FIELD_INTAKE_WINDOW_DAYS * DAY - 1)),
    ).toBe("invited");
    expect(
      fieldIntakeState({ status: "invited", invitedAt }, at(FIELD_INTAKE_WINDOW_DAYS * DAY)),
    ).toBe("expired");
    for (const status of ["activated", "existing", "cancelled"] as const) {
      expect(fieldIntakeState({ status, invitedAt }, at(365 * DAY))).toBe(status);
    }
  });
});
