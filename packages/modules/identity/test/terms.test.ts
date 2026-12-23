// Accepting the terms and conditions (igs-pharma#305): one proof per account with the version, language
// and time, written at sign-up (system) or by the customer, never changed or deleted. Real Postgres.
import { type IsolatedDatabase, createIsolatedDatabase } from "@igs/db/testing";
import { isDomainError } from "@igs/kernel";
import { type KernelTestHandles, actors, configureKernelForTests } from "@igs/kernel/testing";
import { createAuditPort, registerAuditAction } from "@igs/module-audit";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  acceptOwnTerms,
  getOwnTermsAcceptances,
  loadRbacCatalogue,
  recordTermsAcceptance,
  registerAuditActions,
} from "../src";
import { termsAcceptances, users } from "../src/schema";

const NOW = new Date("2026-12-23T10:00:00Z");
const hook = actors.system({ id: "better-auth", roles: ["system_auth"] });

let iso: IsolatedDatabase;
let kernel: KernelTestHandles;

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
  kernel.clock.set(NOW);
});

async function person(values: Partial<typeof users.$inferInsert> = {}) {
  const [user] = await iso.db
    .insert(users)
    .values({ name: "Ann", email: `${crypto.randomUUID()}@example.test`, ...values })
    .returning({ id: users.id });
  if (!user) throw new Error("insert failed");
  return {
    id: user.id,
    actor: actors.user({ id: user.id, roles: ["customer"], kind: "customer" }),
  };
}

const rowsOf = (userId: string) =>
  iso.db.select().from(termsAcceptances).where(eq(termsAcceptances.userId, userId));

const codeOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    if (isDomainError(error)) return error.code;
    throw error;
  }
  return "ok";
};

describe("accepting the terms", () => {
  it("the sign-up hook saves the user, version, language and time, once", async () => {
    const ann = await person();
    expect(await getOwnTermsAcceptances({}, ann.actor)).toEqual([]);
    await recordTermsAcceptance({ userId: ann.id, termsVersion: 2, locale: "fr" }, hook);
    await recordTermsAcceptance({ userId: ann.id, termsVersion: 3, locale: "nl" }, hook);
    expect(await getOwnTermsAcceptances({}, ann.actor)).toEqual([
      { termsVersion: 2, locale: "fr", acceptedAt: NOW },
    ]);
    const events = await iso.sql<{ data: Record<string, unknown> }[]>`
      SELECT data FROM audit.events WHERE action = 'identity.terms.accepted' AND entity_id = ${ann.id}
      ORDER BY data->>'repeated'`;
    expect(events.map((event) => event.data)).toEqual([
      { userId: ann.id, termsVersion: 2, locale: "fr", repeated: false },
      { userId: ann.id, termsVersion: 3, locale: "nl", repeated: true },
    ]);
  });

  it("a customer accepts for themselves; a double click leaves one row", async () => {
    const [ann, bo] = [await person(), await person()];
    const input = { termsVersion: null, locale: "de" } as const;
    await Promise.all([acceptOwnTerms(input, ann.actor), acceptOwnTerms(input, ann.actor)]);
    expect(await rowsOf(ann.id)).toHaveLength(1);
    expect(await getOwnTermsAcceptances({}, ann.actor)).toEqual([
      { termsVersion: null, locale: "de", acceptedAt: NOW },
    ]);
    expect(await getOwnTermsAcceptances({}, bo.actor)).toEqual([]);
  });

  it("is refused for staff, a suspended customer, and a customer acting as the hook", async () => {
    const staff = await person({ kind: "staff" });
    const suspended = await person({ status: "suspended" });
    const ann = await person();
    const input = { termsVersion: 1, locale: "nl" } as const;
    expect(await codeOf(recordTermsAcceptance({ userId: staff.id, ...input }, hook))).toBe(
      "identity.user_not_found",
    );
    expect(await codeOf(acceptOwnTerms(input, suspended.actor))).toBe("identity.user_not_found");
    expect(await codeOf(recordTermsAcceptance({ userId: ann.id, ...input }, ann.actor))).toBe(
      "kernel.forbidden",
    );
    for (const { id } of [staff, suspended, ann]) expect(await rowsOf(id)).toEqual([]);
  });

  it("the database refuses to change or delete an acceptance", async () => {
    const ann = await person();
    await acceptOwnTerms({ termsVersion: 1, locale: "nl" }, ann.actor);
    for (const statement of [
      "UPDATE identity.terms_acceptances SET terms_version = 9",
      "DELETE FROM identity.terms_acceptances",
      "TRUNCATE identity.terms_acceptances",
    ]) {
      await expect(iso.sql.unsafe(statement), statement).rejects.toThrow(/append-only/);
    }
    expect(await rowsOf(ann.id)).toHaveLength(1);
  });
});
