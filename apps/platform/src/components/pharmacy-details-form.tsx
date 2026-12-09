"use client";

import {
  PHARMACY_FIELD_MAX,
  PHARMACY_LOCALES,
  type PharmacyField,
  type PharmacyIdentity,
  WEEKDAYS,
  type Weekday,
} from "@igs/config";
import { Alert, Button, Stack, TextField } from "@igs/ui";
import { useActionState, useEffect, useRef, useState } from "react";

import { type PharmacyDetailsState, savePharmacyDetails } from "../app/settings/pharmacy/actions";
import { OpeningWeekEditor, type WeekDraft, weekDraftOf } from "./opening-week-editor";
import { pharmacyErrorMessage, pharmacyFieldMessage } from "./pharmacy-labels";
import { useStaffAuth } from "./staff-auth";

interface Props {
  readonly identity: PharmacyIdentity;
  /** The version the form was opened on (0: never saved). */
  readonly version: number;
}

const LANGUAGE: Record<(typeof PHARMACY_LOCALES)[number], string> = {
  nl: "Dutch",
  fr: "French",
  de: "German",
  en: "English",
};

/** The form's text fields (the week has its own editor). */
type TextFieldName = Exclude<PharmacyField, "openingWeek" | `openingWeek.${Weekday}`>;
type Values = Record<TextFieldName, string>;

const valuesOf = (identity: PharmacyIdentity): Values => ({
  name: identity.name,
  legalName: identity.legalName,
  street: identity.address.street,
  postalCode: identity.address.postalCode,
  city: identity.address.city,
  phone: identity.phone,
  email: identity.email,
  pharmacistTitular: identity.pharmacistTitular,
  authorisationNumber: identity.authorisationNumber,
  vatNumber: identity.vatNumber,
  "openingNote.nl": identity.openingNote.nl,
  "openingNote.fr": identity.openingNote.fr,
  "openingNote.de": identity.openingNote.de,
  "openingNote.en": identity.openingNote.en,
});

/**
 * The pharmacy's public details (igs-pharma#259). Controlled on purpose: React resets an uncontrolled
 * form once its action finishes, and the retry after the passkey check must repeat exactly what was
 * typed (with the same submission id, so it saves once).
 */
export function PharmacyDetailsForm({ identity, version }: Props) {
  const [state, action, pending] = useActionState(savePharmacyDetails, {} as PharmacyDetailsState);
  const auth = useStaffAuth();
  const [values, setValues] = useState<Values>(() => valuesOf(identity));
  const [week, setWeek] = useState<WeekDraft>(() => weekDraftOf(identity.openingWeek));
  const [confirmed, setConfirmed] = useState(!identity.isPlaceholder);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [submissionId, setSubmissionId] = useState(() => crypto.randomUUID());
  const form = useRef<HTMLFormElement>(null);
  const needsFreshProof = state.error === "identity.fresh_mfa_required";

  useEffect(() => {
    if (state.done) setSubmissionId(crypto.randomUUID());
  }, [state]);

  async function confirmAndRetry() {
    setConfirmError(null);
    const failed = await auth.confirmPasskey();
    if (failed) {
      setConfirmError(failed);
      return;
    }
    form.current?.requestSubmit();
  }

  const field = (
    name: TextFieldName,
    label: string,
    options: {
      hint?: string;
      maxLength?: number;
      inputMode?: "tel" | "email" | "numeric";
      optional?: boolean;
    } = {},
  ) => (
    <TextField
      label={label}
      name={name}
      required={!options.optional}
      autoComplete="off"
      maxLength={options.maxLength}
      inputMode={options.inputMode}
      hint={options.hint}
      error={pharmacyFieldMessage(name, state.fields?.[name])}
      value={values[name]}
      onChange={(event) => setValues((v) => ({ ...v, [name]: event.target.value }))}
    />
  );

  return (
    <form ref={form} action={action} data-testid="pharmacy-details-form" noValidate>
      <Stack gap={6}>
        <input type="hidden" name="submissionId" value={submissionId} />
        <input type="hidden" name="expectedVersion" value={version} />

        <fieldset className="grid gap-4">
          <legend className="mb-2 font-display text-xl font-semibold">The pharmacy</legend>
          {field("name", "Shop name", { maxLength: PHARMACY_FIELD_MAX.name })}
          {field("legalName", "Company legal name", {
            maxLength: PHARMACY_FIELD_MAX.legalName,
            hint: "As registered at the Crossroads Bank for Enterprises, for example IGS Pharma BV.",
          })}
          {field("vatNumber", "VAT number", { hint: "For example BE 0123.456.749." })}
          {field("pharmacistTitular", "Pharmacist-titular", {
            maxLength: PHARMACY_FIELD_MAX.pharmacistTitular,
          })}
          {field("authorisationNumber", "Authorisation number", {
            maxLength: PHARMACY_FIELD_MAX.authorisationNumber,
            hint: "The pharmacy's number from the FAMHP.",
          })}
        </fieldset>

        <fieldset className="grid gap-4">
          <legend className="mb-2 font-display text-xl font-semibold">Address and contact</legend>
          {field("street", "Street and number", { maxLength: PHARMACY_FIELD_MAX.street })}
          <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
            {field("postalCode", "Postal code", { inputMode: "numeric", maxLength: 20 })}
            {field("city", "City", { maxLength: PHARMACY_FIELD_MAX.city })}
          </div>
          <p className="text-sm text-[var(--color-text-subtle)]">
            Country: Belgium (shown in each customer's language).
          </p>
          {field("phone", "Phone", { inputMode: "tel", hint: "For example +32 3 123 45 67." })}
          {field("email", "E-mail", { inputMode: "email" })}
        </fieldset>

        <fieldset className="grid gap-4">
          <legend className="mb-2 font-display text-xl font-semibold">Opening hours</legend>
          <p className="text-sm text-[var(--color-text-subtle)]">
            Enter the regular week once, in 24-hour time. The shop shows it in each customer's
            language, with the day names translated. Leave a day blank or tick Closed when the
            pharmacy is closed.
          </p>
          <OpeningWeekEditor
            value={week}
            onChange={setWeek}
            errors={{
              week: pharmacyFieldMessage("openingWeek", state.fields?.openingWeek),
              ...Object.fromEntries(
                WEEKDAYS.map((day) => [
                  day,
                  pharmacyFieldMessage(`openingWeek.${day}`, state.fields?.[`openingWeek.${day}`]),
                ]),
              ),
            }}
          />
          <p className="mt-2 text-sm text-[var(--color-text-subtle)]">
            An optional note under the hours, for example "Closed on public holidays". Write it in
            each language, or leave it blank.
          </p>
          {PHARMACY_LOCALES.map((locale) => (
            <div key={locale} lang={locale}>
              {field(`openingNote.${locale}`, `Note in ${LANGUAGE[locale]} (optional)`, {
                maxLength: PHARMACY_FIELD_MAX.openingNote,
                optional: true,
              })}
            </div>
          ))}
        </fieldset>

        <label className="flex items-start gap-3 rounded-[var(--radius-md)] border border-[var(--color-border)] p-4">
          <input
            type="checkbox"
            name="confirmed"
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
            className="mt-1 h-5 w-5"
          />
          <span>
            <span className="font-semibold">These details are real and final.</span>
            <br />
            <span className="text-sm text-[var(--color-text-subtle)]">
              The shop then stops marking them as placeholders, and the launch checklist counts them
              as done. Leave it unticked to save a draft: values in [brackets] are kept as
              stand-ins.
            </span>
          </span>
        </label>

        {needsFreshProof ? (
          <Alert variant="info" title="Confirm it's you first">
            For this change your own passkey must have confirmed it's you in the last 10 minutes.
          </Alert>
        ) : state.error ? (
          <Alert variant="error" title="That was not saved">
            {pharmacyErrorMessage(state.error)}
          </Alert>
        ) : state.done ? (
          <Alert variant="success" title="Saved">
            {state.confirmed
              ? "The shop shows these details within a minute, in every language."
              : "Saved as a draft: the shop shows them within a minute, still marked as placeholders."}
          </Alert>
        ) : null}
        {confirmError ? (
          <Alert variant="error" title="That didn't work">
            {confirmError}
          </Alert>
        ) : null}
        <div>
          {needsFreshProof ? (
            <Button type="button" onClick={confirmAndRetry} loading={pending}>
              Confirm with your passkey
            </Button>
          ) : (
            <Button type="submit" loading={pending}>
              Save
            </Button>
          )}
        </div>
      </Stack>
    </form>
  );
}
