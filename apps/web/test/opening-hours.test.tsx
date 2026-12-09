// The opening hours as the shop shows them (igs-pharma#262): a line per run of days, in the visitor's
// language, then the note; the stand-in until the owner enters the week.
import { PHARMACY_IDENTITY } from "@igs/config";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { OpeningHours } from "../src/components/opening-hours";

const span = (open: string, close: string) => ({ open, close });
const identity = {
  ...PHARMACY_IDENTITY,
  openingWeek: {
    mon: [span("09:00", "12:30"), span("13:00", "18:30")],
    tue: [span("09:00", "12:30"), span("13:00", "18:30")],
    wed: [span("09:00", "12:30"), span("13:00", "18:30")],
    thu: [span("09:00", "12:30"), span("13:00", "18:30")],
    fri: [span("09:00", "12:30"), span("13:00", "18:30")],
    sat: [span("09:00", "12:30")],
    sun: [],
  },
  openingNote: { nl: "", fr: "Fermé les jours fériés", de: "", en: "" },
};
const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

describe("OpeningHours", () => {
  it("shows each run of days in the visitor's language, then the note", () => {
    expect(text(renderToStaticMarkup(<OpeningHours identity={identity} locale="nl" />))).toBe(
      "ma – vr 09:00–12:30, 13:00–18:30 za 09:00–12:30 zo gesloten",
    );
    const fr = text(renderToStaticMarkup(<OpeningHours identity={identity} locale="fr" />));
    expect(fr).toContain("dim. fermé");
    expect(fr).toMatch(/Fermé les jours fériés$/);
  });

  it("shows the stand-in until the week is entered", () => {
    expect(renderToStaticMarkup(<OpeningHours identity={PHARMACY_IDENTITY} locale="en" />)).toBe(
      "[opening hours]",
    );
  });
});
