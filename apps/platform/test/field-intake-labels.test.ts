import { PERMISSIONS, type Permission } from "@igs/rbac";
import { useCodeRbacCatalogue } from "@igs/rbac/testing";
import { beforeAll, describe, expect, it } from "vitest";

import { actionLabel, entityHref, entityLabel } from "../src/components/audit-labels";
import {
  INTAKE_LOCALES,
  INTAKE_LOCALE_LABELS,
  INTAKE_NOTE_MAX,
  INTAKE_STATE_LABELS,
  INTAKE_STATE_ORDER,
  checkIntakeForm,
  earlyAccessPath,
  intakeListParams,
  intakeOutcomeMessage,
  isIntakeLocale,
  sendCountLabel,
  signUpPath,
} from "../src/components/field-intake-labels";
import { identityErrorMessage } from "../src/components/identity-labels";
import { visibleNav } from "../src/lib/nav";

const ok = { email: "an.peeters@example.be", locale: "fr", note: "" };

describe("checkIntakeForm", () => {
  it("accepts an address and a language; the note is optional", () => {
    expect(checkIntakeForm(ok)).toEqual({});
    expect(
      checkIntakeForm({ ...ok, email: "  an.peeters@example.be  ", note: "At the counter" }),
    ).toEqual({});
  });

  it("asks for an address, and a plausible one", () => {
    expect(checkIntakeForm({ ...ok, email: "" }).email).toMatch(/Enter their e-mail/);
    expect(checkIntakeForm({ ...ok, email: "   " }).email).toMatch(/Enter their e-mail/);
    for (const bad of ["an.peeters", "an@", "@example.be", "an peeters@example.be", "an@example"]) {
      expect(checkIntakeForm({ ...ok, email: bad }).email, bad).toMatch(/doesn't look like/);
    }
    expect(checkIntakeForm({ ...ok, email: `${"a".repeat(250)}@x.be` }).email).toMatch(
      /doesn't look like/,
    );
  });

  it("only the four shop languages, and a short note", () => {
    expect(checkIntakeForm({ ...ok, locale: "es" }).locale).toBeDefined();
    expect(checkIntakeForm({ ...ok, note: "x".repeat(INTAKE_NOTE_MAX) })).toEqual({});
    expect(checkIntakeForm({ ...ok, note: "x".repeat(INTAKE_NOTE_MAX + 1) }).note).toMatch(/200/);
  });
});

describe("labels", () => {
  it("every state has a label, a badge and help, in the filter order", () => {
    expect([...INTAKE_STATE_ORDER].sort()).toEqual(Object.keys(INTAKE_STATE_LABELS).sort());
    for (const state of INTAKE_STATE_ORDER) {
      const { label, help } = INTAKE_STATE_LABELS[state];
      expect(label, state).not.toBe("");
      expect(help, state).not.toBe("");
    }
    expect(INTAKE_STATE_LABELS.activated.label).toBe("Signed up");
  });

  it("the mail languages and the storefront links in that language", () => {
    expect(INTAKE_LOCALES.map((l) => INTAKE_LOCALE_LABELS[l])).toEqual([
      "Dutch",
      "French",
      "German",
      "English",
    ]);
    expect(isIntakeLocale("de")).toBe(true);
    expect(isIntakeLocale("DE")).toBe(false);
    expect(signUpPath("fr")).toBe("/fr/account/sign-up");
    expect(earlyAccessPath("nl")).toBe("/nl/early-access");
  });

  it("says what happened after a submit", () => {
    expect(intakeOutcomeMessage("invited", false)).toMatch(/Invitation sent/);
    expect(intakeOutcomeMessage("invited", true)).toMatch(/before launch/);
    expect(intakeOutcomeMessage("renewed", false)).toMatch(/sent again/);
    expect(intakeOutcomeMessage("existing", false)).toMatch(/No mail was sent/);
    expect(intakeOutcomeMessage("existing", true, true)).toMatch(/can now see the shop/);
    expect(intakeOutcomeMessage("existing", true, false)).toMatch(/cannot sign in right now/);
    expect([0, 1, 3].map(sendCountLabel)).toEqual(["No mail sent", "Sent once", "Sent 3 times"]);
  });

  it("the field intake errors read as sentences", () => {
    for (const code of [
      "identity.field_intake.staff_address",
      "identity.field_intake.state_changed",
      "identity.field_intake.not_found",
      "identity.field_intake.sent_recently",
      "identity.field_intake.rate_limited",
    ]) {
      expect(identityErrorMessage(code), code).not.toBe("That didn't work. Try again.");
    }
  });

  it("the audit trail names the intake actions and links back to the page", () => {
    expect(actionLabel("identity.field_intake.registered")).toBe("Customer invited (field intake)");
    expect(actionLabel("identity.field_intake.activated")).toBe("Invited customer signed up");
    expect(entityLabel("field_intake")).toBe("Field intake");
    expect(entityHref("field_intake", "0190a3b2-0000-7000-8000-000000000001")).toBe(
      "/field-intake",
    );
  });
});

describe("navigation", () => {
  const holding =
    (...granted: Permission[]) =>
    (_roles: readonly string[], permission: Permission) =>
      granted.includes(permission);

  it("Field intake shows under Shop to whoever may invite customers, and to nobody else", () => {
    const shop = (can: ReturnType<typeof holding>) =>
      visibleNav([], can)
        .find((group) => group.label === "Shop")
        ?.items.map((i) => i.label);
    expect(shop(holding(PERMISSIONS.customers.invite))).toEqual(["Field intake"]);
    expect(shop(holding(PERMISSIONS.orders.read))).toEqual(["Orders"]);
  });

  beforeAll(() => useCodeRbacCatalogue());

  it("every staff role sees it with the real catalogue", () => {
    for (const role of [
      "owner",
      "pharmacist_titular",
      "pharmacist",
      "pharmacy_assistant",
      "customer_service",
      "content_editor",
    ]) {
      const items = visibleNav([role]).flatMap((group) => group.items.map((i) => i.href));
      expect(items, role).toContain("/field-intake");
    }
  });
});

describe("intakeListParams", () => {
  it("reads a known state and a limit, rounded into range", () => {
    expect(intakeListParams({})).toEqual({ state: "all", limit: 25 });
    expect(intakeListParams({ state: "invited", limit: "50" })).toEqual({
      state: "invited",
      limit: 50,
    });
    expect(intakeListParams({ state: "nope", limit: "3" })).toEqual({ state: "all", limit: 25 });
    expect(intakeListParams({ state: ["invited"], limit: "9999" })).toEqual({
      state: "all",
      limit: 500,
    });
    expect(intakeListParams({ limit: "1.5" }).limit).toBe(25);
  });
});
