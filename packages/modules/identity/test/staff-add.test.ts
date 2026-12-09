// igs-pharma#256: "Add staff member" on the Staff page. Real Postgres, the RBAC catalogue from the
// database, the real audit port.
import { type IsolatedDatabase, createIsolatedDatabase } from "@igs/db/testing";
import { isDomainError } from "@igs/kernel";
import { type KernelTestHandles, actors, configureKernelForTests } from "@igs/kernel/testing";
import { createAuditPort, registerAuditAction } from "@igs/module-audit";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  FRESH_MFA_MS,
  addStaffMember,
  loadActor,
  loadRbacCatalogue,
  redeemEnrolmentToken,
  registerAuditActions,
} from "../src";
import { userRoles, users } from "../src/schema";

let iso: IsolatedDatabase;
let kernel: KernelTestHandles;
const OWNER_ID = crypto.randomUUID();

beforeAll(async () => {
  iso = await createIsolatedDatabase();
  await loadRbacCatalogue(iso.db);
  registerAuditActions(registerAuditAction);
  await iso.db.insert(users).values({
    id: OWNER_ID,
    name: "Owner",
    email: `owner.${OWNER_ID}@example.test`,
    kind: "staff",
  });
});
afterAll(async () => {
  await iso?.drop();
});
beforeEach(() => {
  kernel = configureKernelForTests({ db: iso.db, audit: createAuditPort() });
  kernel.clock.set(new Date());
});

const owner = (roles = ["owner"], ageMs = 0) =>
  actors.user({
    id: OWNER_ID,
    roles,
    kind: "staff",
    mfaVerified: true,
    mfaVerifiedAt: new Date(kernel.clock.now().getTime() - ageMs),
    passkeyCheckedAt: new Date(kernel.clock.now().getTime() - ageMs),
  });

const address = () => `New.${crypto.randomUUID().slice(0, 8)}+igs@Example.test`;

const codeOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    if (isDomainError(error)) return error.code;
    throw error;
  }
  return "ok";
};

describe("identity.staff.add", () => {
  it("creates an active staff account with the role, an enrolment token and an audit entry", async () => {
    const email = address();
    const { userId, token, expiresAt } = await addStaffMember(
      { email, name: " Second Owner ", roleKey: "owner" },
      owner(),
    );
    const [row] = await iso.db.select().from(users).where(eq(users.id, userId));
    expect(row).toMatchObject({
      email: email.toLowerCase(),
      name: "Second Owner",
      kind: "staff",
      status: "active",
    });
    const roles = await iso.db.select().from(userRoles).where(eq(userRoles.userId, userId));
    expect(roles.map((r) => [r.roleKey, r.grantedBy])).toEqual([["owner", OWNER_ID]]);
    expect(expiresAt.getTime() - kernel.clock.now().getTime()).toBe(15 * 60_000);
    expect(await redeemEnrolmentToken(iso.db, token)).toBe(userId);
    const actor = await loadActor(iso.db, userId);
    expect(actor).toMatchObject({ kind: "staff", roles: ["owner"], mfaVerified: false });
    const audit = await iso.sql<{ action: string; actor_id: string; data: unknown }[]>`
      SELECT action, actor_id, data FROM audit.events WHERE entity_id = ${userId}`;
    expect(audit).toEqual([
      { action: "identity.staff.added", actor_id: OWNER_ID, data: { userId, roleKey: "owner" } },
    ]);
  });

  it("refuses an address that already has an account, customer or staff", async () => {
    const email = address();
    await iso.db
      .insert(users)
      .values({ name: "Shopper", email: email.toLowerCase(), kind: "customer" });
    expect(await codeOf(addStaffMember({ email, name: "X", roleKey: "owner" }, owner()))).toBe(
      "identity.email_taken",
    );
    const staffEmail = address();
    await addStaffMember({ email: staffEmail, name: "Y", roleKey: "customer_service" }, owner());
    expect(
      await codeOf(addStaffMember({ email: staffEmail, name: "Y", roleKey: "owner" }, owner())),
    ).toBe("identity.email_taken");
  });

  it("needs a fresh passkey check, an owner, and a non-pharmacist staff role", async () => {
    const input = { email: address(), name: "Z", roleKey: "owner" as const };
    expect(await codeOf(addStaffMember(input, owner(["owner"], FRESH_MFA_MS + 1)))).toBe(
      "identity.fresh_mfa_required",
    );
    expect(await codeOf(addStaffMember(input, owner(["pharmacy_assistant"])))).not.toBe("ok");
    expect(await codeOf(addStaffMember({ ...input, roleKey: "pharmacist" }, owner()))).toBe(
      "identity.pharmacist_role_requires_titular",
    );
    expect(await codeOf(addStaffMember({ ...input, roleKey: "customer" }, owner()))).toBe(
      "identity.role_kind_mismatch",
    );
    const [none] = await iso.sql<{ n: number }[]>`
      SELECT count(*)::int AS n FROM identity.users WHERE email = ${input.email.toLowerCase()}`;
    expect(none?.n).toBe(0);
  });
});
