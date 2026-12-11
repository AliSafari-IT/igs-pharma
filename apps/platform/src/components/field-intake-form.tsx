"use client";

import { Alert, Button, Label, Select, Stack, TextField, Textarea } from "@igs/ui";
import { useActionState, useEffect, useId, useRef, useState } from "react";

import { type FieldIntakeActionState, registerIntake } from "../app/field-intake/actions";
import {
  INTAKE_LOCALES,
  INTAKE_LOCALE_LABELS,
  INTAKE_NOTE_MAX,
  type IntakeFormErrors,
  checkIntakeForm,
  intakeOutcomeMessage,
} from "./field-intake-labels";
import { identityErrorMessage } from "./identity-labels";
import { useStaffAuth } from "./staff-auth";

interface Props {
  /** The actor manages early access (the owner): the form offers to open the shop before launch. */
  readonly canGrantEarlyAccess: boolean;
}

/**
 * The Field intake form: who to invite (their e-mail address), the language of the mail and an
 * optional note for colleagues. The form checks itself first (`checkIntakeForm`); the server checks
 * again. With early access ticked the server may ask for a fresh passkey check: the form confirms it
 * and submits the SAME form again (same submission id, so one invitation).
 */
export function FieldIntakeForm({ canGrantEarlyAccess }: Props) {
  const auth = useStaffAuth();
  const [state, action, pending] = useActionState(registerIntake, {} as FieldIntakeActionState);
  const form = useRef<HTMLFormElement>(null);
  const id = useId();
  const [submissionId, setSubmissionId] = useState(() => crypto.randomUUID());
  // controlled: the retry after the passkey check repeats exactly what was entered
  const [email, setEmail] = useState("");
  const [locale, setLocale] = useState("nl");
  const [note, setNote] = useState("");
  const [earlyAccess, setEarlyAccess] = useState(false);
  const [errors, setErrors] = useState<IntakeFormErrors>({});
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [lastDone, setLastDone] = useState<number | undefined>(undefined);
  const needsFreshProof = state.error === "identity.fresh_mfa_required";

  useEffect(() => {
    if (state.doneAt && state.doneAt !== lastDone) {
      setLastDone(state.doneAt);
      setSubmissionId(crypto.randomUUID());
      setEmail("");
      setNote("");
      setEarlyAccess(false);
      form.current?.querySelector<HTMLInputElement>("input[name=email]")?.focus();
    }
  }, [state.doneAt, lastDone]);

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    const found = checkIntakeForm({ email, locale, note });
    setErrors(found);
    if (Object.keys(found).length > 0) event.preventDefault();
  }

  // the passkey prompt runs before the server action, so `pending` cannot cover it: one at a time
  const confirmingRef = useRef(false);
  const [confirming, setConfirming] = useState(false);
  async function confirmAndRetry() {
    if (confirmingRef.current) return;
    confirmingRef.current = true;
    setConfirming(true);
    setConfirmError(null);
    try {
      const failed = await auth.confirmPasskey();
      if (failed) {
        setConfirmError(failed);
        return;
      }
      form.current?.requestSubmit();
    } finally {
      confirmingRef.current = false;
      setConfirming(false);
    }
  }

  const succeeded = state.outcome && state.doneAt === lastDone;

  return (
    <form
      ref={form}
      action={action}
      onSubmit={onSubmit}
      noValidate
      aria-labelledby={`${id}-title`}
      data-testid="field-intake-form"
      className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6"
    >
      <Stack gap={4}>
        <div>
          <h2 id={`${id}-title`} className="font-display text-2xl font-semibold">
            Invite a customer
          </h2>
          <p className="text-sm text-[var(--color-text-muted)]">
            They get a mail with a link to create their own account; we never create it for them.
          </p>
        </div>
        <input type="hidden" name="submissionId" value={submissionId} />
        <TextField
          label="E-mail address"
          name="email"
          type="email"
          inputMode="email"
          required
          maxLength={254}
          autoComplete="off"
          placeholder="name@example.be"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={errors.email}
          hint="Spell it back to them: the invitation only reaches this address."
        />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-locale`} required>
            Language of the mail
          </Label>
          <Select
            id={`${id}-locale`}
            name="locale"
            value={locale}
            onChange={(event) => setLocale(event.target.value)}
            invalid={Boolean(errors.locale)}
          >
            {INTAKE_LOCALES.map((value) => (
              <option key={value} value={value}>
                {INTAKE_LOCALE_LABELS[value]}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-note`}>Note for colleagues (optional)</Label>
          <p id={`${id}-note-hint`} className="text-sm text-[var(--color-text-muted)]">
            E.g. "asked at the counter". Never health information or medicines.
          </p>
          <Textarea
            id={`${id}-note`}
            name="note"
            rows={2}
            maxLength={INTAKE_NOTE_MAX}
            aria-describedby={`${id}-note-hint`}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            invalid={Boolean(errors.note)}
          />
          <span className="self-end text-xs text-[var(--color-text-muted)]" aria-live="polite">
            {note.length}/{INTAKE_NOTE_MAX}
          </span>
        </div>
        {canGrantEarlyAccess ? (
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              name="earlyAccess"
              className="mt-1"
              checked={earlyAccess}
              onChange={(event) => setEarlyAccess(event.target.checked)}
            />
            <span>
              Also let them see the shop before launch (30 days)
              <span className="block text-sm text-[var(--color-text-muted)]">
                Asks for your passkey. It shows on the Early access page too.
              </span>
            </span>
          </label>
        ) : null}
        {succeeded && state.outcome ? (
          <Alert variant="success" title="Done" data-testid="field-intake-done">
            {intakeOutcomeMessage(state.outcome, state.earlyAccess ?? false, state.earlyAccessNow)}
          </Alert>
        ) : needsFreshProof ? (
          <Alert variant="info" title="Confirm it's you first">
            To open the shop for them, your own passkey must have confirmed it's you in the last 10
            minutes.
          </Alert>
        ) : state.error ? (
          <Alert variant="error" title="Nobody was invited">
            {identityErrorMessage(state.error)}
          </Alert>
        ) : null}
        {confirmError ? (
          <Alert variant="error" title="That didn't work">
            {confirmError}
          </Alert>
        ) : null}
        {needsFreshProof ? (
          <Button type="button" onClick={confirmAndRetry} loading={pending || confirming}>
            Confirm with your passkey
          </Button>
        ) : (
          <Button type="submit" loading={pending} data-testid="field-intake-submit">
            Send invitation
          </Button>
        )}
      </Stack>
    </form>
  );
}
