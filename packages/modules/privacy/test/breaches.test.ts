// The breach register (GDPR art. 33–34) and the register of processing activities (art. 30) against
// real Postgres, with the RBAC catalogue from the database and the real audit port.
import { randomUUID } from "node:crypto";

import { type IsolatedDatabase, createIsolatedDatabase } from "@igs/db/testing";
import { type Actor, isDomainError } from "@igs/kernel";
import { type KernelTestHandles, configureKernelForTests } from "@igs/kernel/testing";
import { createAuditPort, registerAuditAction } from "@igs/module-audit";
import { loadRbacCatalogue } from "@igs/module-identity";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  archiveProcessingActivity,
  assessBreach,
  createBreach,
  createProcessingActivity,
  getBreach,
  listBreaches,
  listProcessingActivities,
  processingRegisterCsv,
  recordBreachAuthorityNotice,
  recordBreachSubjectNotice,
  registerAuditActions,
  transitionBreach,
  updateBreach,
  updateProcessingActivity,
} from "../src";

let iso: IsolatedDatabase;
let kernel: KernelTestHandles;
let clockNow: Date;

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
  clockNow = new Date();
  kernel.clock.set(clockNow);
});

const staff = (...roles: string[]): Actor => ({
  type: "user",
  id: randomUUID(),
  roles,
  kind: "staff",
  mfaVerified: true,
});
const owner = staff("owner");
const titular = staff("pharmacist_titular");
const HOUR = 3_600_000;

const codeOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    if (isDomainError(error)) return error.code;
    throw error;
  }
  return "ok";
};

const ago = (hours: number) => new Date(clockNow.getTime() - hours * HOUR).toISOString();

const facts = (awareHoursAgo = 1) => ({
  title: "Order list sent to the wrong address",
  awareAt: ago(awareHoursAgo),
  natures: ["confidentiality"],
  dataCategories: ["identity", "orders", "health"],
  description: "A daily order export was e-mailed to a wrong recipient.",
  subjectsApprox: "12",
});

const newBreach = async (awareHoursAgo = 1) =>
  (await createBreach(facts(awareHoursAgo), owner)).breachId;

const auditFor = (entityId: string) =>
  iso.sql<{ action: string; data: Record<string, unknown> }[]>`
    SELECT action, data FROM audit.events WHERE entity_id = ${entityId} ORDER BY seq`;

describe("privacy breach register", () => {
  it("logs a breach with a running 72-hour clock, audited without its text", async () => {
    const id = await newBreach(10);
    const view = await getBreach({ breachId: id }, owner);
    expect(view.status).toBe("open");
    expect(view.risk).toBe("unassessed");
    expect(view.subjectsApprox).toBe(12);
    expect(view.authorityDueAt.getTime()).toBe(new Date(ago(10)).getTime() + 72 * HOUR);
    expect(view.hoursLeft).toBe(62);
    expect(view.authorityOverdue).toBe(false);
    expect(view.events.map((e) => e.kind)).toEqual(["created"]);
    const audit = await auditFor(id);
    expect(audit).toEqual([
      { action: "privacy.breach.created", data: { breachId: id, healthData: true } },
    ]);
    expect(JSON.stringify(audit)).not.toContain("wrong");
  });

  it("refuses an awareness moment in the future and an occurrence after awareness", async () => {
    expect(await codeOf(createBreach({ ...facts(), awareAt: ago(-1) }, owner))).toBe(
      "privacy.breach_aware_at_invalid",
    );
    expect(await codeOf(createBreach({ ...facts(5), occurredAt: ago(1) }, owner))).toBe(
      "privacy.breach_occurred_at_invalid",
    );
  });

  it("is overdue after 72 hours unless assessed unlikely or notified", async () => {
    const late = await newBreach(80);
    const ruledOut = await newBreach(80);
    await assessBreach({ breachId: ruledOut, risk: "unlikely", reason: "Encrypted file" }, owner);
    expect((await getBreach({ breachId: late }, owner)).authorityOverdue).toBe(true);
    expect((await getBreach({ breachId: ruledOut }, owner)).authorityOverdue).toBe(false);
    const page = await listBreaches({}, owner);
    expect(page.overdueTotal).toBeGreaterThanOrEqual(1);
    expect(page.items.find((i) => i.id === late)?.authorityOverdue).toBe(true);
  });

  it("asks for reasons when the authority is told after 72 hours", async () => {
    const id = await newBreach(80);
    await assessBreach({ breachId: id, risk: "risk", reason: "Health data exposed" }, owner);
    expect(
      await codeOf(recordBreachAuthorityNotice({ breachId: id, notifiedAt: ago(0) }, owner)),
    ).toBe("privacy.breach_late_reason_required");
    expect(
      await codeOf(recordBreachAuthorityNotice({ breachId: id, notifiedAt: ago(81) }, owner)),
    ).toBe("privacy.breach_notice_date_invalid");
    const { late } = await recordBreachAuthorityNotice(
      { breachId: id, notifiedAt: ago(0), reference: "GBA-123", lateReason: "Found at weekend" },
      owner,
    );
    expect(late).toBe(true);
    const view = await getBreach({ breachId: id }, owner);
    expect(view.authorityLate).toBe(true);
    expect(view.authorityReference).toBe("GBA-123");
    expect(view.hoursLeft).toBeNull();
    expect(
      await codeOf(recordBreachAuthorityNotice({ breachId: id, notifiedAt: ago(0) }, owner)),
    ).toBe("privacy.breach_authority_already_notified");
    expect(await codeOf(updateBreach({ breachId: id, ...facts(70) }, owner))).toBe(
      "privacy.breach_aware_at_locked",
    );
  });

  it("closes only when assessed and every required notice is recorded", async () => {
    const id = await newBreach(2);
    expect(await codeOf(transitionBreach({ breachId: id, to: "closed" }, owner))).toBe(
      "privacy.breach_close_blocked",
    );
    await assessBreach({ breachId: id, risk: "high_risk", reason: "Health data" }, titular);
    expect((await getBreach({ breachId: id }, owner)).closeBlockers).toEqual([
      "privacy.breach_authority_notice_missing",
      "privacy.breach_subject_notice_missing",
    ]);
    await recordBreachAuthorityNotice({ breachId: id, notifiedAt: ago(1) }, owner);
    expect(
      await codeOf(
        recordBreachSubjectNotice(
          { breachId: id, notifiedAt: ago(1), exemption: "risk_removed" },
          owner,
        ),
      ),
    ).toBe("privacy.breach_subject_notice_invalid");
    await recordBreachSubjectNotice({ breachId: id, exemption: "unintelligible" }, owner);
    await transitionBreach({ breachId: id, to: "contained" }, owner);
    await transitionBreach({ breachId: id, to: "closed" }, owner);
    const view = await getBreach({ breachId: id }, owner);
    expect(view.status).toBe("closed");
    expect(view.closedAt).not.toBeNull();
    expect(view.events.map((e) => e.kind)).toEqual([
      "created",
      "assessed",
      "authority_notified",
      "subjects_notified",
      "status",
      "status",
    ]);
    expect(await codeOf(assessBreach({ breachId: id, risk: "risk", reason: "x" }, owner))).toBe(
      "privacy.breach_closed",
    );
    expect(await codeOf(transitionBreach({ breachId: id, to: "open" }, owner))).toBe(
      "privacy.breach_invalid_transition",
    );
  });

  it("keeps the timeline append-only", async () => {
    const id = await newBreach();
    await expect(
      iso.sql`UPDATE privacy.breach_events SET note = 'x' WHERE breach_id = ${id}`,
    ).rejects.toThrow(/append-only/);
    await expect(
      iso.sql`DELETE FROM privacy.breach_events WHERE breach_id = ${id}`,
    ).rejects.toThrow(/append-only/);
  });

  it("is for the owner and the titular pharmacist only", async () => {
    for (const roles of [["pharmacist"], ["pharmacy_assistant"], ["customer_service"]]) {
      expect(await codeOf(createBreach(facts(), staff(...roles)))).toBe("kernel.forbidden");
      expect(await codeOf(listBreaches({}, staff(...roles)))).toBe("kernel.forbidden");
    }
    expect(await codeOf(listBreaches({}, titular))).toBe("ok");
  });
});

describe("privacy register of processing activities", () => {
  it("is seeded from the privacy notice and lists in order", async () => {
    const list = await listProcessingActivities({}, owner);
    expect(list.length).toBeGreaterThanOrEqual(9);
    expect(list[0]?.name).toBe("Customer accounts");
    expect(list.find((a) => a.name === "Pharmaceutical review")?.art9Condition).toBe("health_care");
  });

  it("adds, changes and archives an activity, audited with ids and the basis only", async () => {
    const input = {
      name: "Loyalty card",
      purpose: "Points on purchases",
      lawfulBasis: "consent",
      dataSubjects: "Customers who join",
      dataCategories: ["identity", "orders"],
      recipients: "None",
      retention: "Until the card is cancelled",
      security: "Access by role",
    };
    const { activityId } = await createProcessingActivity(input, owner);
    await updateProcessingActivity({ activityId, ...input, transfers: "None" }, owner);
    await archiveProcessingActivity({ activityId }, owner);
    expect((await listProcessingActivities({}, owner)).some((a) => a.id === activityId)).toBe(
      false,
    );
    const all = await listProcessingActivities({ includeArchived: true }, owner);
    expect(all.find((a) => a.id === activityId)?.archivedAt).not.toBeNull();
    expect(await codeOf(updateProcessingActivity({ activityId, ...input }, owner))).toBe(
      "privacy.activity_archived",
    );
    expect((await auditFor(activityId)).map((a) => a.action)).toEqual([
      "privacy.register.activity_created",
      "privacy.register.activity_updated",
      "privacy.register.activity_archived",
    ]);
    // the titular pharmacist reads, the owner changes
    expect(await codeOf(listProcessingActivities({}, titular))).toBe("ok");
    expect(await codeOf(createProcessingActivity(input, titular))).toBe("kernel.forbidden");
  });

  it("exports CSV with formula injection neutralised", () => {
    const csv = processingRegisterCsv(
      [
        {
          id: randomUUID(),
          name: '=HYPERLINK("x")',
          purpose: 'Say "hi"',
          lawfulBasis: "contract",
          art9Condition: null,
          dataSubjects: "Customers",
          dataCategories: ["identity", "contact"],
          recipients: "None",
          transfers: null,
          retention: "1 year",
          security: "TLS",
          position: 1,
          archivedAt: null,
          updatedBy: "x",
          updatedAt: new Date("2026-12-01T00:00:00Z"),
        },
      ],
      "Pharmacy BV",
    );
    expect(csv).toContain('"Controller","Pharmacy BV"');
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain('"Say ""hi"""');
    expect(csv).toContain('"identity; contact"');
    expect(csv).toContain('"None"');
  });
});
