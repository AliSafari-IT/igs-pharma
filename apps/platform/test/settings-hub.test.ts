// The settings overview: how each setting reads at a glance, the search, and who sees which card.
// The module reads are faked; each one checks its own permission again in the real code (D-005).
import type { ResolvedActor } from "@igs/auth";
import { PHARMACY_IDENTITY, STARTER_TEXTS } from "@igs/config";
import { useCodeRbacCatalogue } from "@igs/rbac/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  deliveryCard,
  launchCard,
  legalCard,
  matchesSearch,
  needingAttention,
  pharmacyCard,
  promoCard,
  promoStatus,
  serverCard,
  staffCard,
} from "../src/lib/settings-hub";

const fakes = {
  getDeliverySettings: vi.fn(),
  getPharmacyDetails: vi.fn(),
  getPublicPharmacyIdentity: vi.fn(),
  listLegalDocuments: vi.fn(),
  getPromoAdmin: vi.fn(),
  listStaff: vi.fn(),
  logger: { error: vi.fn() },
};
vi.mock("@igs/module-orders", () => ({ getDeliverySettings: fakes.getDeliverySettings }));
vi.mock("@igs/module-pharmacy", () => ({
  getPharmacyDetails: fakes.getPharmacyDetails,
  getPublicPharmacyIdentity: fakes.getPublicPharmacyIdentity,
  listLegalDocuments: fakes.listLegalDocuments,
}));
vi.mock("@igs/module-promo", () => ({ getPromoAdmin: fakes.getPromoAdmin }));
vi.mock("@igs/module-identity", () => ({ listStaff: fakes.listStaff }));
vi.mock("@igs/observability/logger", () => ({ logger: fakes.logger }));

useCodeRbacCatalogue();

const NOW = new Date("2026-12-11T10:00:00Z");
const ok = <T>(data: T) => ({ state: "ok" as const, data });

const delivery = {
  priceCents: 495,
  freeFromCents: 4900,
  isDefault: false,
  version: 2,
  updatedAt: NOW,
};
const promo = {
  audience: "storefront" as const,
  enabled: true,
  startsAt: null,
  endsAt: null,
  defaultMediaId: "0192f000-0000-7000-8000-000000000001",
  linkUrl: "",
  texts: STARTER_TEXTS,
  isDefault: false,
  contentVersion: 3,
  rev: 4,
  updatedAt: NOW,
  media: [],
};
const member = (name: string, passkeys: number, totp = false, status = "active") => ({
  id: name,
  name,
  email: `${name}@example.test`,
  status: status as "active" | "suspended",
  roles: ["pharmacist"],
  passkeys,
  totp,
});

describe("the cards", () => {
  it("pharmacy details: not filled in, a draft, or confirmed", () => {
    const base = { identity: PHARMACY_IDENTITY, version: 0, updatedAt: null };
    expect(pharmacyCard(ok({ ...base, isDefault: true })).status).toEqual({
      tone: "attention",
      label: "Not filled in",
    });
    expect(pharmacyCard(ok({ ...base, isDefault: false })).status?.label).toBe(
      "Draft, not confirmed",
    );
    const confirmed = pharmacyCard(
      ok({ ...base, isDefault: false, identity: { ...PHARMACY_IDENTITY, isPlaceholder: false } }),
    );
    expect(confirmed.status?.tone).toBe("ok");
    expect(confirmed.facts.find((f) => f.label === "Name")?.value).toBe(PHARMACY_IDENTITY.name);
  });

  it("delivery: shows the amounts, flags the defaults, and reads a missing threshold as never free", () => {
    const card = deliveryCard(ok(delivery));
    expect(card.status?.tone).toBe("ok");
    expect(card.facts.slice(0, 2)).toEqual([
      { label: "Home delivery", value: "€ 4.95" },
      { label: "Free from", value: "€ 49.00" },
    ]);
    const defaults = deliveryCard(
      ok({ ...delivery, isDefault: true, priceCents: 0, freeFromCents: null }),
    );
    expect(defaults.status?.tone).toBe("attention");
    expect(defaults.facts.slice(0, 2).map((f) => f.value)).toEqual(["Free", "Never free"]);
  });

  it("a source that failed reads as an error, never as a missing card", () => {
    expect(deliveryCard({ state: "error" }).status).toEqual({
      tone: "error",
      label: "Could not be loaded",
    });
    expect(deliveryCard({ state: "error" }).facts).toEqual([]);
  });

  it("the promo: off, scheduled, showing or ended, by its switch and its dates", () => {
    expect(promoStatus({ enabled: false, startsAt: null, endsAt: null }, NOW).label).toBe(
      "Switched off",
    );
    expect(
      promoStatus({ enabled: true, startsAt: new Date("2027-01-01"), endsAt: null }, NOW).label,
    ).toBe("Scheduled");
    expect(promoStatus({ enabled: true, startsAt: null, endsAt: NOW }, NOW).label).toBe("Ended");
    expect(promoStatus({ enabled: true, startsAt: null, endsAt: null }, NOW).label).toBe("Showing");
    expect(promoCard(ok(promo), NOW).facts).toContainEqual({
      label: "Languages with a title",
      value: "4 of 4",
    });
  });

  it("the launch checklist counts what is in place and names what blocks opening", () => {
    const check = (id: string, status: "ok" | "missing" | "elsewhere") => ({
      id,
      items: "1",
      title: `Check ${id}`,
      status,
      detail: "",
    });
    const checks = [check("a", "ok"), check("b", "missing"), check("c", "elsewhere")];
    const card = launchCard({
      checks,
      missing: checks.filter((c) => c.status === "missing"),
      ready: false,
    } as never);
    expect(card.status).toEqual({ tone: "attention", label: "1 item blocks opening" });
    expect(card.facts).toEqual([
      { label: "In place", value: "1 of 3" },
      { label: "Missing", value: "Check b" },
    ]);
  });

  it("staff: flags active members without a second sign-in step, not suspended ones", () => {
    const card = staffCard(
      ok([
        member("a", 1),
        member("b", 0, true),
        member("c", 0),
        member("d", 0, false, "suspended"),
      ]),
    );
    expect(card.status).toEqual({ tone: "attention", label: "1 without a second step" });
    expect(card.facts).toEqual([
      { label: "Active", value: "3" },
      { label: "Suspended", value: "1" },
    ]);
  });

  it("the server card names what is set up, never a value", () => {
    const card = serverCard(
      [
        { name: "SMTP_URL", sensitive: true, set: true },
        { name: "MAIL_FROM", sensitive: false, set: false },
        { name: "SENTRY_DSN", sensitive: true, set: true },
      ],
      "staging",
    );
    const fact = (label: string) => card.facts.find((f) => f.label === label)?.value;
    expect(fact("Environment")).toBe("Staging");
    expect(fact("Outgoing mail")).toBe("Incomplete");
    expect(fact("Error reporting")).toBe("Set up");
    expect(fact("Sendcloud labels")).toBe("Not set up");
    expect(fact("Server settings set")).toBe("2 of 3");
  });
});

describe("matchesSearch", () => {
  const card = deliveryCard(ok(delivery));
  it("matches every word anywhere in the card, ignoring case and accents", () => {
    expect(matchesSearch(card, "")).toBe(true);
    expect(matchesSearch(card, "FREE delivery")).toBe(true);
    expect(matchesSearch(card, "sendcloud")).toBe(true); // a keyword
    expect(matchesSearch(card, "4.95")).toBe(true); // what it is set to
    expect(matchesSearch(card, "délivéry")).toBe(true);
    expect(matchesSearch(card, "delivery passkey")).toBe(false);
  });
});

describe("needingAttention", () => {
  it("keeps what needs someone (attention or a failed read), not what is deliberately off", () => {
    const cards = [
      deliveryCard(ok({ ...delivery, isDefault: true })),
      deliveryCard({ state: "error" }),
      promoCard(ok({ ...promo, enabled: false }), NOW),
      promoCard(ok(promo), NOW),
    ];
    expect(needingAttention(cards).map((c) => c.status?.tone)).toEqual(["attention", "error"]);
  });
});

describe("loadSettingsOverview", () => {
  const load = async (role: string) =>
    (await import("../src/server/settings")).loadSettingsOverview(
      {
        type: "user",
        id: "0192f000-0000-7000-8000-0000000000aa",
        roles: [role],
        kind: "staff",
      } as unknown as ResolvedActor,
      NOW,
    );

  beforeEach(() => {
    for (const fake of [
      fakes.getDeliverySettings,
      fakes.getPharmacyDetails,
      fakes.listLegalDocuments,
      fakes.getPromoAdmin,
      fakes.listStaff,
      fakes.logger.error,
    ]) {
      fake.mockReset();
    }
    fakes.getDeliverySettings.mockResolvedValue(delivery);
    fakes.getPharmacyDetails.mockResolvedValue({
      identity: PHARMACY_IDENTITY,
      isDefault: true,
      version: 0,
      updatedAt: null,
    });
    fakes.getPublicPharmacyIdentity.mockResolvedValue(PHARMACY_IDENTITY);
    fakes.listLegalDocuments.mockResolvedValue(
      (["terms", "privacy", "cookies"] as const).map((document) => ({
        document,
        versions: [],
        published: null,
        draft: null,
      })),
    );
    fakes.getPromoAdmin.mockResolvedValue(promo);
    fakes.listStaff.mockResolvedValue([member("a", 1)]);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("gives the owner every card, the server's settings included, and the history links", async () => {
    const overview = await load("owner");
    expect(overview.cards.map((c) => c.id)).toEqual([
      "pharmacy",
      "legal",
      "delivery",
      "promo",
      "launch",
      "staff",
      "audit",
      "account",
      "server",
    ]);
    expect(overview.canReadAudit).toBe(true);
    expect(overview.serverSettings?.length).toBeGreaterThan(0);
  });

  it("reads nothing a member may not change, and never shows them the server's settings", async () => {
    const overview = await load("content_editor");
    expect(overview.cards.map((c) => c.id)).toEqual(["account"]);
    expect(overview.serverSettings).toBeUndefined();
    expect(fakes.getPharmacyDetails).not.toHaveBeenCalled();
    expect(fakes.listLegalDocuments).not.toHaveBeenCalled();
    expect(fakes.getDeliverySettings).not.toHaveBeenCalled();
    expect(fakes.getPromoAdmin).not.toHaveBeenCalled();
    expect(fakes.listStaff).not.toHaveBeenCalled();
  });

  it("a failing read becomes that card's error state and is logged; the rest still loads", async () => {
    fakes.getPromoAdmin.mockRejectedValue(new Error("database is down"));
    const overview = await load("owner");
    expect(overview.cards.find((c) => c.id === "promo")?.status?.tone).toBe("error");
    expect(overview.cards.find((c) => c.id === "delivery")?.status?.tone).toBe("ok");
    expect(fakes.logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ event: "platform.settings_overview_failed", source: "promo" }),
      expect.any(String),
    );
  });
});

describe("legalCard", () => {
  const history = (published: number | null, draft: number | null) => ({
    versions: [],
    published: published === null ? null : ({ version: published } as never),
    draft: draft === null ? null : ({ version: draft } as never),
  });

  it("needs attention while a text is not published, and names each version", () => {
    const card = legalCard({
      state: "ok",
      data: [
        { document: "terms", ...history(2, 3) },
        { document: "privacy", ...history(null, null) },
        { document: "cookies", ...history(1, null) },
      ],
    });
    expect(card.status).toEqual({ tone: "attention", label: "1 not published yet" });
    expect(card.facts).toEqual([
      { label: "Terms", value: "Version 2" },
      { label: "Privacy", value: "Built-in draft" },
      { label: "Cookies", value: "Version 1" },
    ]);
  });

  it("is fine once every text is published, and says when drafts are open", () => {
    const card = legalCard({
      state: "ok",
      data: [
        { document: "terms", ...history(2, 3) },
        { document: "privacy", ...history(1, null) },
        { document: "cookies", ...history(1, null) },
      ],
    });
    expect(card.status).toEqual({ tone: "ok", label: "Published; 1 draft open" });
  });
});
