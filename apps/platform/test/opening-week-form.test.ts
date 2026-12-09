// The back-office form's week (igs-pharma#262): a closed or blank day posts no spans, and half-typed
// spans reach the server's check instead of being dropped.
import { describe, expect, it } from "vitest";

import { weekFromForm } from "../src/lib/opening-week-form";

describe("weekFromForm", () => {
  it("reads each day's spans; closed and blank days have none", () => {
    const form = new FormData();
    form.set("openingWeek.mon.0.open", "09:00");
    form.set("openingWeek.mon.0.close", "12:30");
    form.set("openingWeek.mon.1.open", "13:00");
    form.set("openingWeek.mon.1.close", "18:30");
    form.set("openingWeek.sat.0.open", "09:00");
    form.set("openingWeek.sat.0.close", "");
    form.set("openingWeek.sun.closed", "on");
    form.set("openingWeek.sun.0.open", "10:00");
    const week = weekFromForm(form);
    expect(week.mon).toEqual([
      { open: "09:00", close: "12:30" },
      { open: "13:00", close: "18:30" },
    ]);
    expect(week.sat).toEqual([{ open: "09:00", close: "" }]);
    expect(week.sun).toEqual([]);
    expect(week.tue).toEqual([]);
  });
});
