"use client";

import { Alert, Button, Label, Stack, TextField, Textarea } from "@igs/ui";
import { useActionState, useId } from "react";

import { type FormState, saveBreach } from "../app/privacy/breach-actions";
import {
  BREACH_NATURE_LABELS,
  BREACH_NATURE_OPTIONS,
  DATA_CATEGORY_LABELS,
  DATA_CATEGORY_OPTIONS,
  breachErrorMessage,
} from "./breach-labels";
import { CheckGroup } from "./check-group";

export interface BreachFormValues {
  readonly title: string;
  readonly awareAt: string;
  readonly occurredAt: string;
  readonly natures: readonly string[];
  readonly dataCategories: readonly string[];
  readonly description: string;
  readonly subjectsApprox: string;
  readonly recordsApprox: string;
  readonly consequences: string;
  readonly measures: string;
}

interface Props {
  /** Set when editing an existing breach. */
  readonly breachId?: string;
  readonly initial: BreachFormValues;
  /** Now on the Brussels clock (the latest allowed moment). */
  readonly now: string;
  readonly awareLocked?: boolean;
}

/** Log a breach, or correct and complete its facts (GDPR art. 33(3) lists what to record). */
export function BreachForm({ breachId, initial, now, awareLocked = false }: Props) {
  const [state, action, pending] = useActionState(saveBreach, {} as FormState);
  const id = useId();
  const typed = state.values as
    | Partial<Record<keyof BreachFormValues, string | string[]>>
    | undefined;
  const value = (name: keyof BreachFormValues): string => {
    const v = typed?.[name] ?? initial[name];
    return typeof v === "string" ? v : "";
  };
  const list = (name: "natures" | "dataCategories"): readonly string[] => {
    const v = typed?.[name];
    return Array.isArray(v) ? v : initial[name];
  };
  const fieldError = (...codes: string[]) =>
    state.error && codes.includes(state.error) ? breachErrorMessage(state.error) : undefined;
  const key = JSON.stringify(state.values ?? {});

  return (
    <form action={action} noValidate key={key}>
      {breachId ? <input type="hidden" name="breachId" value={breachId} /> : null}
      <Stack gap={6}>
        {state.error ? (
          <Alert variant="error" title="The breach was not saved">
            {breachErrorMessage(state.error)}
          </Alert>
        ) : null}
        <p className="text-sm text-[var(--color-text-subtle)]">
          Describe what happened without naming the people concerned: this register may be shown to
          the Data Protection Authority.
        </p>
        <TextField
          label="Short title"
          name="title"
          required
          maxLength={200}
          defaultValue={value("title")}
        />
        <TextField
          label="When you became aware of it (Brussels time)"
          hint="The 72 hours to tell the Data Protection Authority start here."
          name="awareAt"
          type="datetime-local"
          required
          max={now}
          readOnly={awareLocked}
          defaultValue={value("awareAt")}
          error={fieldError("privacy.breach_aware_at_invalid", "privacy.breach_aware_at_locked")}
        />
        <TextField
          label="When it happened, if known"
          name="occurredAt"
          type="datetime-local"
          max={now}
          defaultValue={value("occurredAt")}
          error={fieldError("privacy.breach_occurred_at_invalid")}
        />
        <CheckGroup
          legend="What kind of breach"
          name="natures"
          options={BREACH_NATURE_OPTIONS}
          labels={BREACH_NATURE_LABELS}
          checked={list("natures")}
        />
        <CheckGroup
          legend="Which data"
          name="dataCategories"
          options={DATA_CATEGORY_OPTIONS}
          labels={DATA_CATEGORY_LABELS}
          checked={list("dataCategories")}
        />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-description`} required>
            What happened
          </Label>
          <Textarea
            id={`${id}-description`}
            name="description"
            required
            maxLength={4000}
            rows={4}
            defaultValue={value("description")}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="About how many people"
            hint="Leave empty while unknown"
            name="subjectsApprox"
            type="number"
            min={0}
            defaultValue={value("subjectsApprox")}
          />
          <TextField
            label="About how many records"
            hint="Leave empty while unknown"
            name="recordsApprox"
            type="number"
            min={0}
            defaultValue={value("recordsApprox")}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-consequences`}>Likely consequences for the people</Label>
          <Textarea
            id={`${id}-consequences`}
            name="consequences"
            maxLength={4000}
            rows={3}
            defaultValue={value("consequences")}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-measures`}>Measures taken or planned</Label>
          <Textarea
            id={`${id}-measures`}
            name="measures"
            maxLength={4000}
            rows={3}
            defaultValue={value("measures")}
          />
        </div>
        <div>
          <Button type="submit" loading={pending}>
            {breachId ? "Save changes" : "Log breach"}
          </Button>
        </div>
      </Stack>
    </form>
  );
}
