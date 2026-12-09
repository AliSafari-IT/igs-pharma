"use client";

import { MAX_RANGES_PER_DAY, type OpeningWeek, WEEKDAYS, type Weekday } from "@igs/config";
import { Button, FieldError } from "@igs/ui";
import { useId } from "react";

const DAY: Record<Weekday, string> = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
};

interface Span {
  open: string;
  close: string;
}
/** A day as the form holds it: closed, or up to `MAX_RANGES_PER_DAY` spans ("" while not typed). */
export interface DayDraft {
  closed: boolean;
  spans: Span[];
}
export type WeekDraft = Record<Weekday, DayDraft>;

const emptySpans = (): Span[] =>
  Array.from({ length: MAX_RANGES_PER_DAY }, () => ({ open: "", close: "" }));

/** The saved week as the form's starting point; with none, every day blank (not closed). */
export function weekDraftOf(week: OpeningWeek | null): WeekDraft {
  return Object.fromEntries(
    WEEKDAYS.map((day) => {
      const saved = week?.[day] ?? [];
      const spans = emptySpans().map((blank, i) => saved[i] ?? blank);
      return [day, { closed: week !== null && saved.length === 0, spans }];
    }),
  ) as WeekDraft;
}

interface Props {
  readonly value: WeekDraft;
  readonly onChange: (next: WeekDraft) => void;
  /** The message per day (`openingWeek.mon` …) and for the whole week (`openingWeek`). */
  readonly errors: Partial<Record<Weekday | "week", string | undefined>>;
}

/**
 * The regular week (igs-pharma#262): per day "Closed", or up to two spans (a lunch break makes two),
 * in 24-hour time. The inputs post as `openingWeek.<day>.<n>.open|close` and
 * `openingWeek.<day>.closed`; the server checks everything again.
 */
export function OpeningWeekEditor({ value, onChange, errors }: Props) {
  const id = useId();
  const setDay = (day: Weekday, next: DayDraft) => onChange({ ...value, [day]: next });
  const copyMonday = () =>
    onChange({
      ...value,
      ...Object.fromEntries(
        (["tue", "wed", "thu", "fri"] as const).map((day) => [
          day,
          { closed: value.mon.closed, spans: value.mon.spans.map((s) => ({ ...s })) },
        ]),
      ),
    });

  return (
    <div className="grid gap-3">
      {errors.week ? <FieldError id={`${id}-week`}>{errors.week}</FieldError> : null}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[var(--color-text-subtle)]">
              <th scope="col" className="py-1 pr-3 font-medium">
                Day
              </th>
              <th scope="col" className="py-1 pr-3 font-medium">
                Closed
              </th>
              <th scope="col" className="py-1 pr-3 font-medium">
                Opens – closes
              </th>
              <th scope="col" className="py-1 font-medium">
                After a break (optional)
              </th>
            </tr>
          </thead>
          <tbody>
            {WEEKDAYS.map((day) => {
              const draft = value[day];
              const error = errors[day];
              const errorId = `${id}-${day}-error`;
              return (
                <tr key={day} className="border-t border-[var(--color-border)] align-top">
                  <th scope="row" className="py-2 pr-3 text-left font-semibold">
                    {DAY[day]}
                  </th>
                  <td className="py-2 pr-3">
                    <input
                      type="checkbox"
                      name={`openingWeek.${day}.closed`}
                      aria-label={`${DAY[day]}: closed`}
                      checked={draft.closed}
                      onChange={(event) =>
                        setDay(day, {
                          closed: event.target.checked,
                          spans: event.target.checked ? emptySpans() : draft.spans,
                        })
                      }
                      className="mt-2 h-5 w-5"
                    />
                  </td>
                  {draft.spans.map((span, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: a fixed slot per span
                    <td key={i} className="py-2 pr-3">
                      <span className="flex items-center gap-1">
                        {(["open", "close"] as const).map((end) => (
                          <input
                            key={end}
                            type="time"
                            step={300}
                            name={`openingWeek.${day}.${i}.${end}`}
                            aria-label={`${DAY[day]}, ${i === 0 ? "first" : "second"} span: ${end === "open" ? "opens" : "closes"}`}
                            aria-invalid={error ? true : undefined}
                            aria-describedby={error ? errorId : undefined}
                            disabled={draft.closed}
                            value={span[end]}
                            onChange={(event) =>
                              setDay(day, {
                                closed: false,
                                spans: draft.spans.map((s, j) =>
                                  j === i ? { ...s, [end]: event.target.value } : s,
                                ),
                              })
                            }
                            className="min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-bg)] px-2 disabled:opacity-50"
                          />
                        ))}
                      </span>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {WEEKDAYS.filter((day) => errors[day]).map((day) => (
        <FieldError key={day} id={`${id}-${day}-error`}>
          {DAY[day]}: {errors[day]}
        </FieldError>
      ))}
      <div>
        <Button type="button" variant="secondary" onClick={copyMonday}>
          Copy Monday to Tuesday–Friday
        </Button>
      </div>
    </div>
  );
}
