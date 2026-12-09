import * as inventory from "@igs/module-inventory";
import { describe, expect, it } from "vitest";

// loaded with the file, not inside a test: the module's cold import alone can pass the 30 s test
// timeout on a busy CI runner
import * as labels from "../src/components/stock-labels";
import { stockErrorMessage } from "../src/components/stock-labels";

describe("stockErrorMessage", () => {
  it("has a specific message for every import refusal", () => {
    for (const code of [
      "inventory.import_stale",
      "inventory.import_plan_expired",
      "inventory.import_plan_not_found",
      "inventory.negative_stock",
    ]) {
      expect(stockErrorMessage(code), code).not.toBe(stockErrorMessage("inventory.unknown_code"));
    }
    expect(stockErrorMessage("inventory.import_stale")).toMatch(/Upload the file again/);
  });
});

describe("reservations (igs-pharma#99)", () => {
  it("labels the new movement reason, the kinds and the release reasons", async () => {
    const labels = await import("../src/components/stock-labels");
    expect(labels.REASON_LABELS.sale).toBe("Sale (picked for an order)");
    expect(labels.KIND_LABELS).toEqual({ hold: "Checkout in progress", order: "Order" });
    expect(Object.keys(labels.RELEASE_REASON_LABELS).sort()).toEqual(
      [...labels.RELEASE_REASON_OPTIONS].sort(),
    );
  });

  it("explains the reservation refusals", () => {
    for (const code of [
      "inventory.reservation_not_found",
      "inventory.reservation_not_active",
      "inventory.insufficient_stock",
      "inventory.reservation_expired",
      "inventory.reservation_mismatch",
      "inventory.reservation_quantity_mismatch",
    ]) {
      expect(stockErrorMessage(code), code).not.toBe(stockErrorMessage("inventory.unknown_code"));
    }
  });

  it("says how long ago something was", async () => {
    const { formatAge } = await import("../src/components/stock-labels");
    const now = new Date("2026-10-14T12:00:00Z");
    const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000);
    expect(formatAge(ago(0), now)).toBe("just now");
    expect(formatAge(ago(14), now)).toBe("14 min");
    expect(formatAge(ago(60), now)).toBe("1 h");
    expect(formatAge(ago(125), now)).toBe("2 h 5 min");
    expect(formatAge(ago(60 * 24 * 3), now)).toBe("3 days");
    // a clock a little behind never prints a negative age
    expect(formatAge(new Date(now.getTime() + 5_000), now)).toBe("just now");
  });
});

describe("recalls (igs-pharma#187)", () => {
  it("copies the module's sources and note limit for client components, and labels each", () => {
    expect([...labels.RECALL_SOURCE_OPTIONS]).toEqual([...inventory.RECALL_SOURCES]);
    expect(labels.RECALL_NOTE_LIMIT).toBe(inventory.RECALL_NOTE_MAX);
    expect(Object.keys(labels.RECALL_SOURCE_LABELS).sort()).toEqual(
      [...inventory.RECALL_SOURCES].sort(),
    );
  });

  it("explains the recall refusals", () => {
    for (const code of [
      "inventory.lot_under_recall",
      "inventory.recall_active",
      "inventory.recall_not_found",
      "inventory.recall_ended",
      "inventory.recall_lots_missing",
      "inventory.lot_not_in_recall",
      "inventory.recall_end_guard_missing",
      "orders.recall_orders_open",
      "orders.recall_notices_missing",
    ]) {
      expect(stockErrorMessage(code), code).not.toBe(stockErrorMessage("inventory.unknown_code"));
    }
  });
});

describe("recall disposals (igs-pharma#189)", () => {
  it("copies the module's disposal methods and labels each, and the new movement reason", async () => {
    const labels = await import("../src/components/stock-labels");
    const inventory = await import("@igs/module-inventory");
    expect([...labels.DISPOSAL_METHOD_OPTIONS]).toEqual([...inventory.DISPOSAL_METHODS]);
    expect(Object.keys(labels.DISPOSAL_METHOD_LABELS).sort()).toEqual(
      [...inventory.DISPOSAL_METHODS].sort(),
    );
    expect(labels.REASON_LABELS.disposal).toBe("Recalled stock disposed of");
  });
});
