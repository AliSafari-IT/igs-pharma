"use client";

import { Alert, Button, Label, Select, Stack, TextField, Textarea } from "@igs/ui";
import { useActionState, useId } from "react";

import { type FormState, archiveActivity, saveActivity } from "../app/privacy/breach-actions";
import {
  ART9_LABELS,
  ART9_OPTIONS,
  DATA_CATEGORY_LABELS,
  DATA_CATEGORY_OPTIONS,
  LAWFUL_BASIS_LABELS,
  LAWFUL_BASIS_OPTIONS,
  breachErrorMessage,
} from "./breach-labels";
import { CheckGroup } from "./check-group";

export interface ActivityFormValues {
  readonly name: string;
  readonly purpose: string;
  readonly lawfulBasis: string;
  readonly art9Condition: string;
  readonly dataSubjects: string;
  readonly dataCategories: readonly string[];
  readonly recipients: string;
  readonly transfers: string;
  readonly retention: string;
  readonly security: string;
}

const BLOCKS = [
  ["purpose", "Purpose", "Why the data is processed."],
  ["recipients", "Recipients", "Who receives the data: providers, authorities, the accountant."],
  [
    "transfers",
    "Transfers outside the EEA",
    "Leave empty when there are none. Otherwise: where to, and the safeguard.",
  ],
  ["retention", "How long it is kept", "Per kind of data, with the rule that sets it."],
  ["security", "Security measures", "The technical and organisational measures."],
] as const;

/** Add or change one processing activity of the register (GDPR art. 30(1)). */
export function ActivityForm({
  activityId,
  initial,
}: {
  readonly activityId?: string;
  readonly initial: ActivityFormValues;
}) {
  const [state, action, pending] = useActionState(saveActivity, {} as FormState);
  const id = useId();
  const typed = state.values as
    | Partial<Record<keyof ActivityFormValues, string | string[]>>
    | undefined;
  const value = (name: Exclude<keyof ActivityFormValues, "dataCategories">): string => {
    const v = typed?.[name] ?? initial[name];
    return typeof v === "string" ? v : "";
  };
  const categories = Array.isArray(typed?.dataCategories)
    ? typed.dataCategories
    : initial.dataCategories;

  return (
    <form action={action} noValidate key={JSON.stringify(state.values ?? {})}>
      {activityId ? <input type="hidden" name="activityId" value={activityId} /> : null}
      <Stack gap={6}>
        {state.error ? (
          <Alert variant="error" title="The activity was not saved">
            {breachErrorMessage(state.error)}
          </Alert>
        ) : null}
        <TextField label="Name" name="name" required maxLength={200} defaultValue={value("name")} />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-basis`} required>
            Lawful basis
          </Label>
          <Select
            id={`${id}-basis`}
            name="lawfulBasis"
            required
            defaultValue={value("lawfulBasis")}
          >
            {LAWFUL_BASIS_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {LAWFUL_BASIS_LABELS[option]}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-art9`}>Health data condition</Label>
          <Select id={`${id}-art9`} name="art9Condition" defaultValue={value("art9Condition")}>
            <option value="">No health data</option>
            {ART9_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {ART9_LABELS[option]}
              </option>
            ))}
          </Select>
        </div>
        <TextField
          label="Whose data"
          hint="For example: webshop customers, staff"
          name="dataSubjects"
          required
          maxLength={200}
          defaultValue={value("dataSubjects")}
        />
        <CheckGroup
          legend="Which data"
          name="dataCategories"
          options={DATA_CATEGORY_OPTIONS}
          labels={DATA_CATEGORY_LABELS}
          checked={categories}
        />
        {BLOCKS.map(([name, label, hint]) => (
          <div key={name} className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-${name}`} required={name !== "transfers"}>
              {label}
            </Label>
            <p className="text-sm text-[var(--color-text-subtle)]">{hint}</p>
            <Textarea
              id={`${id}-${name}`}
              name={name}
              required={name !== "transfers"}
              maxLength={2000}
              rows={3}
              defaultValue={value(name)}
            />
          </div>
        ))}
        <div>
          <Button type="submit" loading={pending}>
            {activityId ? "Save changes" : "Add activity"}
          </Button>
        </div>
      </Stack>
    </form>
  );
}

/** Archive: the activity leaves the register but stays on record. */
export function ArchiveActivityButton({ activityId }: { readonly activityId: string }) {
  const [state, action, pending] = useActionState(archiveActivity, {} as FormState);
  return (
    <form action={action}>
      <input type="hidden" name="activityId" value={activityId} />
      <Stack gap={2}>
        {state.error ? (
          <Alert variant="error" title="Not archived">
            {breachErrorMessage(state.error)}
          </Alert>
        ) : null}
        <div>
          <Button type="submit" variant="danger" loading={pending}>
            Archive this activity
          </Button>
        </div>
      </Stack>
    </form>
  );
}
