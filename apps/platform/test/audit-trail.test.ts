// The audit trail's timeline: wordings, tones, links to follow, and day groups.
import { registerKernelAuditActions } from "@igs/kernel";
import { registerAuditActions as catalog } from "@igs/module-catalog";
import { registerAuditActions as identity } from "@igs/module-identity";
import { registerAuditActions as inventory } from "@igs/module-inventory";
import { registerAuditActions as invoicing } from "@igs/module-invoicing";
import { registerAuditActions as orders } from "@igs/module-orders";
import { registerAuditActions as pharmacy } from "@igs/module-pharmacy";
import { registerAuditActions as pricing } from "@igs/module-pricing";
import { registerAuditActions as privacy } from "@igs/module-privacy";
import { describe, expect, it } from "vitest";

import {
  AUDIT_DOMAINS,
  AUDIT_LENSES,
  REFUSED_ACTION,
  RETIRED_ACTIONS,
  actionDomain,
  actionLabel,
  actionTone,
  auditHrefWith,
  dataKeyLabel,
  dayHeading,
  entityHref,
  entityLabel,
  filtersOf,
  groupByDay,
  isId,
  knownActionLabels,
  sensitiveActions,
} from "../src/components/audit-labels";

/** Every action the back-office's composition root registers. */
function recordedActions(): string[] {
  const names: string[] = [];
  const collect = (action: string) => {
    names.push(action);
  };
  registerKernelAuditActions(collect);
  for (const register of [
    catalog,
    identity,
    inventory,
    invoicing,
    orders,
    pharmacy,
    pricing,
    privacy,
  ]) {
    register(collect);
  }
  return names;
}

describe("every recorded action reads well", () => {
  const actions = recordedActions();

  it("has a wording in words and a known part of the business", () => {
    expect(actions.length).toBeGreaterThan(50);
    for (const action of actions) {
      const label = actionLabel(action);
      expect(label, action).not.toContain(".");
      expect(label, action).not.toContain("_");
      expect(Object.values(AUDIT_DOMAINS), action).toContain(actionDomain(action));
    }
  });

  it("names only real actions in its hand-written lists", () => {
    // a retired action (no code records it any more) is named on purpose: its old entries remain
    const named = [...actions, ...RETIRED_ACTIONS];
    for (const action of [...knownActionLabels(), ...sensitiveActions()]) {
      expect(named, action).toContain(action);
    }
    for (const action of RETIRED_ACTIONS) expect(actions, action).not.toContain(action);
  });

  it("offers a view for every part of the business with actions", () => {
    const prefixes = AUDIT_LENSES.flatMap((lens) => (lens.action ? [lens.action] : []));
    for (const prefix of prefixes) {
      expect(
        actions.some((a) => a.startsWith(prefix)),
        prefix,
      ).toBe(true);
    }
  });
});

describe("wordings and tones", () => {
  it("says what happened", () => {
    expect(actionLabel("orders.order.placed")).toBe("Order placed");
    expect(actionLabel("identity.early_access.approved")).toBe("Early access approved");
    expect(actionLabel("identity.mfa.enrolled")).toBe("Two-step sign-in set up");
    expect(actionLabel(REFUSED_ACTION)).toBe("Refused");
    expect(actionLabel("odd")).toBe("odd");
  });

  it("marks refusals and changes worth a second look", () => {
    expect(actionTone(REFUSED_ACTION)).toBe("refused");
    expect(actionTone("identity.role.granted")).toBe("sensitive");
    // a removed workflow keeps the weight of its old entries (igs-pharma#281)
    expect(actionTone("identity.early_access.revoked")).toBe("sensitive");
    expect(actionTone("orders.order.placed")).toBe("routine");
  });

  it("names records and links to their page where there is one", () => {
    expect(entityLabel("dsr_request")).toBe("Data request");
    expect(entityLabel("order")).toBe("Order");
    expect(entityHref("product", "p-1")).toBe("/products/p-1");
    expect(entityHref("order", "a/b")).toBe("/orders/a%2Fb");
    expect(entityHref("user", "u-1")).toBeNull();
    expect(entityHref(null, "x")).toBeNull();
  });

  it("reads data keys and spots ids", () => {
    expect(dataKeyLabel("productId")).toBe("Product id");
    expect(dataKeyLabel("from_cnk")).toBe("From cnk");
    expect(isId("0198c2a7-1234-7abc-8def-0123456789ab")).toBe(true);
    expect(isId("kernel.forbidden")).toBe(false);
  });
});

describe("days", () => {
  it("heads today and yesterday in words, older days in full", () => {
    expect(dayHeading("2026-12-11", "2026-12-11")).toBe("Today");
    expect(dayHeading("2026-12-10", "2026-12-11")).toBe("Yesterday");
    expect(dayHeading("2026-12-08", "2026-12-11")).toBe("Tuesday, 8 December 2026");
  });

  it("groups entries by their Brussels day, newest first", () => {
    const items = [
      { at: new Date("2026-12-10T23:30:00Z") }, // already the 11th in Brussels
      { at: new Date("2026-12-10T22:30:00Z") },
      { at: new Date("2026-12-10T08:00:00Z") },
    ];
    expect(groupByDay(items).map((g) => [g.day, g.items.length])).toEqual([
      ["2026-12-11", 1],
      ["2026-12-10", 2],
    ]);
  });
});

describe("auditHrefWith", () => {
  const filters = filtersOf(
    { from: "2026-12-01", to: "2026-12-11", refused: "1", actor: "u-1", page: "3" },
    new Date("2026-12-11T10:00:00Z"),
  );

  it("changes one filter, keeps the rest and goes back to the first page", () => {
    expect(auditHrefWith(filters, { entityId: "e-1" })).toBe(
      "/audit?from=2026-12-01&to=2026-12-11&refused=1&actor=u-1&entity=e-1",
    );
    expect(auditHrefWith(filters, { actorId: null })).toBe(
      "/audit?from=2026-12-01&to=2026-12-11&refused=1",
    );
  });

  it("leaves 'refused only' when an action is chosen", () => {
    expect(auditHrefWith(filters, { action: "orders." })).toBe(
      "/audit?from=2026-12-01&to=2026-12-11&action=orders.&actor=u-1",
    );
  });
});
