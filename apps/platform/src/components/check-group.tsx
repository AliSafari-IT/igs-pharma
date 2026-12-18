"use client";

/** A fieldset of checkboxes that all post under one name (several values). */
export function CheckGroup({
  legend,
  name,
  options,
  labels,
  checked,
  error,
}: {
  readonly legend: string;
  readonly name: string;
  readonly options: readonly string[];
  readonly labels: Readonly<Record<string, string>>;
  readonly checked: readonly string[];
  readonly error?: string | undefined;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 font-semibold">
        {legend} <span aria-hidden="true">*</span>
      </legend>
      {options.map((option) => (
        <label key={option} className="flex items-start gap-2">
          <input
            type="checkbox"
            name={name}
            value={option}
            defaultChecked={checked.includes(option)}
            className="mt-0.5 size-5 shrink-0 accent-[var(--color-primary)]"
          />
          {labels[option]}
        </label>
      ))}
      {error ? <p className="text-sm text-[var(--color-error-text)]">{error}</p> : null}
    </fieldset>
  );
}
