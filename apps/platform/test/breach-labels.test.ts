// The breach register's labels and the Brussels wall-time conversion of its date fields.
import { describe, expect, it } from "vitest";

import {
  breachErrorMessage,
  brusselsInputToIso,
  hoursLabel,
  isoToBrusselsInput,
} from "../src/components/breach-labels";

describe("Brussels datetime-local", () => {
  it("reads the wall clock in winter and summer", () => {
    expect(brusselsInputToIso("2026-12-18T09:30")).toBe("2026-12-18T08:30:00.000Z");
    expect(brusselsInputToIso("2026-07-01T09:30")).toBe("2026-07-01T07:30:00.000Z");
  });

  it("refuses what is not a wall time", () => {
    for (const bad of ["", "2026-12-18", "2026-13-01T10:00", "2026-12-18T25:00", "now"]) {
      expect(brusselsInputToIso(bad), bad).toBe("");
    }
  });

  it("round-trips an instant", () => {
    const at = new Date("2026-03-29T05:15:00Z");
    expect(brusselsInputToIso(isoToBrusselsInput(at))).toBe(at.toISOString());
  });
});

describe("labels", () => {
  it("says how many hours are left or late", () => {
    expect(hoursLabel(61)).toBe("61 hours left");
    expect(hoursLabel(1)).toBe("1 hour left");
    expect(hoursLabel(0)).toBe("Due within the hour");
    expect(hoursLabel(-5)).toBe("5 hours late");
  });

  it("has a message for the breach error codes and a fallback", () => {
    expect(breachErrorMessage("privacy.breach_late_reason_required")).toMatch(/72 hours/);
    expect(breachErrorMessage("nope")).toBe("That didn't work. Try again.");
  });
});
