import { MAX_RANGES_PER_DAY, WEEKDAYS, type Weekday } from "@igs/config";

/** The week as the action reads it from the form: a closed or blank day has no spans. */
export function weekFromForm(form: FormData): Record<Weekday, { open: string; close: string }[]> {
  const text = (name: string) => {
    const v = form.get(name);
    return typeof v === "string" ? v : "";
  };
  return Object.fromEntries(
    WEEKDAYS.map((day) => {
      if (text(`openingWeek.${day}.closed`) === "on") return [day, []];
      const spans = Array.from({ length: MAX_RANGES_PER_DAY }, (_, i) => ({
        open: text(`openingWeek.${day}.${i}.open`),
        close: text(`openingWeek.${day}.${i}.close`),
      })).filter((s) => s.open !== "" || s.close !== "");
      return [day, spans];
    }),
  ) as Record<Weekday, { open: string; close: string }[]>;
}
