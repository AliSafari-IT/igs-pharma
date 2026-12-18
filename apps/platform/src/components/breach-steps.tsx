"use client";

import type { BreachStatus } from "@igs/module-privacy";
import { Alert, Button, Label, Select, Stack, TextField, Textarea } from "@igs/ui";
import { useActionState, useId, useState } from "react";

import {
  type FormState,
  assess,
  moveBreach,
  recordAuthority,
  recordSubjects,
} from "../app/privacy/breach-actions";
import {
  BREACH_EXEMPTION_LABELS,
  BREACH_EXEMPTION_OPTIONS,
  BREACH_RISK_LABELS,
  BREACH_RISK_OPTIONS,
  BREACH_STATUS_LABELS,
  breachErrorMessage,
} from "./breach-labels";

const v = (state: FormState, name: string, fallback = ""): string => {
  const value = state.values?.[name];
  return typeof value === "string" ? value : fallback;
};

/** Assess (or revise) the risk to the people concerned, with the reasoning (art. 33(5)). */
export function BreachAssessForm({
  breachId,
  risk,
  reason,
}: {
  readonly breachId: string;
  readonly risk: string;
  readonly reason: string;
}) {
  const [state, action, pending] = useActionState(assess, {} as FormState);
  const id = useId();
  return (
    <form action={action} noValidate key={JSON.stringify(state.values ?? {})}>
      <input type="hidden" name="breachId" value={breachId} />
      <Stack gap={4}>
        {state.error ? (
          <Alert variant="error" title="The assessment was not saved">
            {breachErrorMessage(state.error)}
          </Alert>
        ) : null}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-risk`} required>
            Risk to the people concerned
          </Label>
          <Select
            id={`${id}-risk`}
            name="risk"
            required
            defaultValue={v(state, "risk", risk === "unassessed" ? "risk" : risk)}
          >
            {BREACH_RISK_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {BREACH_RISK_LABELS[option]}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-reason`} required>
            Why
          </Label>
          <Textarea
            id={`${id}-reason`}
            name="reason"
            required
            maxLength={4000}
            rows={3}
            defaultValue={v(state, "reason", reason)}
          />
        </div>
        <div>
          <Button type="submit" variant="secondary" loading={pending}>
            Save assessment
          </Button>
        </div>
      </Stack>
    </form>
  );
}

/** Record when the Data Protection Authority was told, with reasons when after 72 hours. */
export function BreachAuthorityForm({
  breachId,
  now,
  dueAt,
}: {
  readonly breachId: string;
  /** Now on the Brussels clock (`datetime-local`). */
  readonly now: string;
  /** The 72-hour deadline on the Brussels clock (`datetime-local`). */
  readonly dueAt: string;
}) {
  const [state, action, pending] = useActionState(recordAuthority, {} as FormState);
  const id = useId();
  const [at, setAt] = useState(v(state, "notifiedAt", now));
  const late = at > dueAt;
  return (
    <form action={action} noValidate>
      <input type="hidden" name="breachId" value={breachId} />
      <Stack gap={4}>
        {state.error ? (
          <Alert variant="error" title="The notice was not recorded">
            {breachErrorMessage(state.error)}
          </Alert>
        ) : null}
        <TextField
          label="Told on (Brussels time)"
          name="notifiedAt"
          type="datetime-local"
          required
          max={now}
          value={at}
          onChange={(event) => setAt(event.target.value)}
        />
        <TextField
          label="The authority's file reference"
          hint="If you received one"
          name="reference"
          maxLength={100}
          defaultValue={v(state, "reference")}
        />
        {late ? (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-late`} required>
              Why it was told after 72 hours
            </Label>
            <Textarea
              id={`${id}-late`}
              name="lateReason"
              required
              maxLength={4000}
              rows={3}
              defaultValue={v(state, "lateReason")}
            />
          </div>
        ) : null}
        <div>
          <Button type="submit" variant="secondary" loading={pending}>
            Record notice to the authority
          </Button>
        </div>
      </Stack>
    </form>
  );
}

/** Record that the people concerned were told (art. 34(1)), or why not (art. 34(3)). */
export function BreachSubjectsForm({
  breachId,
  now,
}: {
  readonly breachId: string;
  readonly now: string;
}) {
  const [state, action, pending] = useActionState(recordSubjects, {} as FormState);
  const id = useId();
  const [outcome, setOutcome] = useState(v(state, "outcome", "told"));
  return (
    <form action={action} noValidate>
      <input type="hidden" name="breachId" value={breachId} />
      <Stack gap={4}>
        {state.error ? (
          <Alert variant="error" title="This was not recorded">
            {breachErrorMessage(state.error)}
          </Alert>
        ) : null}
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-semibold">The people concerned</legend>
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name="outcome"
              value="told"
              checked={outcome === "told"}
              onChange={() => setOutcome("told")}
              className="size-5 accent-[var(--color-primary)]"
            />
            Were told
          </label>
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name="outcome"
              value="exempt"
              checked={outcome === "exempt"}
              onChange={() => setOutcome("exempt")}
              className="size-5 accent-[var(--color-primary)]"
            />
            Are not told one by one (GDPR art. 34(3))
          </label>
        </fieldset>
        {outcome === "told" ? (
          <TextField
            label="Told on (Brussels time)"
            name="notifiedAt"
            type="datetime-local"
            required
            max={now}
            defaultValue={v(state, "notifiedAt", now)}
          />
        ) : (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-exemption`} required>
              Why not
            </Label>
            <Select
              id={`${id}-exemption`}
              name="exemption"
              required
              defaultValue={v(state, "exemption", "unintelligible")}
            >
              {BREACH_EXEMPTION_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {BREACH_EXEMPTION_LABELS[option]}
                </option>
              ))}
            </Select>
          </div>
        )}
        <div>
          <Button type="submit" variant="secondary" loading={pending}>
            Record
          </Button>
        </div>
      </Stack>
    </form>
  );
}

/** Contained / Close buttons. */
export function BreachStatusButtons({
  breachId,
  nextStatuses,
}: {
  readonly breachId: string;
  readonly nextStatuses: readonly BreachStatus[];
}) {
  const [state, action, pending] = useActionState(moveBreach, {} as FormState);
  return (
    <Stack gap={2}>
      {state.error ? (
        <Alert variant="error" title="The status was not changed">
          {breachErrorMessage(state.error)}
        </Alert>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {nextStatuses.map((status) => (
          <form action={action} key={status}>
            <input type="hidden" name="breachId" value={breachId} />
            <input type="hidden" name="to" value={status} />
            <Button type="submit" variant="secondary" loading={pending}>
              Mark {BREACH_STATUS_LABELS[status].toLowerCase()}
            </Button>
          </form>
        ))}
      </div>
    </Stack>
  );
}
