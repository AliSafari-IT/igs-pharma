import { getFeatureFlags } from "@igs/config/feature-flags";
import { PERMISSIONS, type Permission } from "@igs/rbac";
import { describe, expect, it } from "vitest";

import { NAV, isActive, visibleNav } from "../src/lib/nav";

/** A stand-in for `hasPermission`: these roles hold exactly these permissions. */
const holding =
  (...granted: Permission[]) =>
  (_roles: readonly string[], permission: Permission) =>
    granted.includes(permission);

const labels = (groups: ReturnType<typeof visibleNav>) =>
  groups.map((g) => `${g.label}: ${g.items.map((i) => i.label).join(", ")}`);

describe("visibleNav", () => {
  it("shows everything to someone who holds every permission, in the fixed group order", () => {
    const all = holding(
      PERMISSIONS.orders.read,
      PERMISSIONS.catalog.productsRead,
      PERMISSIONS.inventory.stockRead,
      PERMISSIONS.privacy.dsrRead,
      PERMISSIONS.privacy.consentRead,
      PERMISSIONS.privacy.breachRead,
      PERMISSIONS.privacy.registerRead,
      PERMISSIONS.staff.manage,
      PERMISSIONS.customers.read,
      PERMISSIONS.orders.deliverySettingsManage,
      PERMISSIONS.messaging.read,
    );
    expect(labels(visibleNav([], all))).toEqual([
      "Shop: Orders, Stock, Recalls",
      "Catalogue: Products, Categories",
      "Admin: Data requests, Consents, Data breaches, Processing register, Staff, Customers, E-mails, Your account",
      "Settings: All settings, Delivery, Launch checklist",
    ]);
  });

  it("shows Finance only while invoices are switched on, to who may read them (#309)", () => {
    const can = holding(PERMISSIONS.invoicing.read);
    const on = { ...getFeatureFlags(), invoices: true };
    expect(labels(visibleNav([], can, on))).toEqual(["Finance: Invoices", "Admin: Your account"]);
    expect(labels(visibleNav([], can, { ...on, invoices: false }))).toEqual([
      "Admin: Your account",
    ]);
    expect(labels(visibleNav([], holding(), on))).toEqual(["Admin: Your account"]);
  });

  it("leaves out an item without its permission, and a group with no item left", () => {
    expect(labels(visibleNav([], holding(PERMISSIONS.catalog.productsRead)))).toEqual([
      "Catalogue: Products, Categories",
      "Admin: Your account",
    ]);
    expect(labels(visibleNav([], holding(PERMISSIONS.privacy.consentRead)))).toEqual([
      "Admin: Consents, Your account",
    ]);
  });

  it("shows the settings overview to who holds any one of its permissions, and to nobody else", () => {
    expect(labels(visibleNav([], holding(PERMISSIONS.storefront.promoManage)))).toEqual([
      "Admin: Your account",
      "Settings: All settings, What's new video",
    ]);
    expect(labels(visibleNav([], holding(PERMISSIONS.audit.eventsRead)))).toEqual([
      "Admin: Audit trail, Your account",
      "Settings: All settings",
    ]);
  });

  it("always keeps the account page, which needs no permission", () => {
    expect(labels(visibleNav([], holding()))).toEqual(["Admin: Your account"]);
  });

  it("lists every page once (no link appears in two groups)", () => {
    const hrefs = NAV.flatMap((g) => g.items.map((i) => i.href));
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});

describe("isActive", () => {
  it("marks the page itself and the pages below it, not a page that merely starts the same", () => {
    expect(isActive("/products", "/products")).toBe(true);
    expect(isActive("/products/0192", "/products")).toBe(true);
    expect(isActive("/privacy/requests/9", "/privacy/requests")).toBe(true);
    expect(isActive("/products-old", "/products")).toBe(false);
    expect(isActive("/privacy/consents", "/privacy/requests")).toBe(false);
  });

  it("an exact item is active on its own page only (the overview, not its sub-pages)", () => {
    expect(isActive("/settings", "/settings", true)).toBe(true);
    expect(isActive("/settings/promo", "/settings", true)).toBe(false);
    expect(isActive("/settings/promo", "/settings")).toBe(true);
  });
});
