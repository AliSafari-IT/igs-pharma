import {
  type PharmacyIdentity,
  openingHoursIn,
  openingHoursLines,
  openingNoteIn,
} from "@igs/config";

/**
 * The pharmacy's opening hours in the visitor's language (igs-pharma#262): one line per day or run of
 * days with the same hours ("ma – vr 09:00–12:30, 13:00–18:30"), then the owner's note; the stand-in
 * until the owner has entered the week. Day names and "closed" come from `@igs/config`.
 */
export function OpeningHours({
  identity,
  locale,
}: {
  readonly identity: PharmacyIdentity;
  readonly locale: string;
}) {
  const lines = openingHoursLines(identity, locale);
  if (lines.length === 0) return <>{openingHoursIn(identity, locale)}</>;
  const note = openingNoteIn(identity, locale);
  return (
    <span data-testid="opening-hours" className="block">
      {lines.map((line) => (
        <span key={line.days} className="block">
          <span className="inline-block min-w-[5.5rem]">{line.days}</span> {line.hours}
        </span>
      ))}
      {note ? <span className="block text-[var(--color-text-subtle)]">{note}</span> : null}
    </span>
  );
}
