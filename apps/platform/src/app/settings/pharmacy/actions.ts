"use server";

import { PHARMACY_LOCALES, type PharmacyField } from "@igs/config";
import { isDomainError } from "@igs/kernel";
import { setPharmacyDetails } from "@igs/module-pharmacy";
import { revalidatePath } from "next/cache";

import { weekFromForm } from "../../../lib/opening-week-form";
import { requestOrigin, requireStaffActor } from "../../../server/actor";
import { ensureKernelConfigured } from "../../../server/kernel";

/** The "Pharmacy details" form (igs-pharma#259). */
export interface PharmacyDetailsState {
  readonly error?: string;
  /** One issue code per field that was refused (`required`, `too_long`, `invalid`, `stand_in`). */
  readonly fields?: Partial<Record<PharmacyField, string>>;
  readonly done?: boolean;
  /** Whether the saved details are confirmed (the placeholder note is gone). */
  readonly confirmed?: boolean;
}

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/**
 * Saves the pharmacy's details. The command checks everything again (permission: the owner; the
 * fields; the version; a passkey check from the last 10 minutes: `identity.fresh_mfa_required`, which
 * the form answers by asking for the passkey and submitting the SAME form again). The `submissionId`
 * is the kernel's idempotency key, so a retry or a double submit saves once.
 */
export async function savePharmacyDetails(
  _previous: PharmacyDetailsState,
  form: FormData,
): Promise<PharmacyDetailsState> {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const expectedText = text(form, "expectedVersion");
  const confirmed = text(form, "confirmed") === "on";
  try {
    await setPharmacyDetails(
      {
        name: text(form, "name"),
        legalName: text(form, "legalName"),
        street: text(form, "street"),
        postalCode: text(form, "postalCode"),
        city: text(form, "city"),
        phone: text(form, "phone"),
        email: text(form, "email"),
        pharmacistTitular: text(form, "pharmacistTitular"),
        authorisationNumber: text(form, "authorisationNumber"),
        vatNumber: text(form, "vatNumber"),
        openingWeek: weekFromForm(form),
        openingNote: Object.fromEntries(
          PHARMACY_LOCALES.map((locale) => [locale, text(form, `openingNote.${locale}`)]),
        ) as Record<(typeof PHARMACY_LOCALES)[number], string>,
        confirmed,
        expectedVersion: /^\d{1,9}$/.test(expectedText) ? Number(expectedText) : -1,
      },
      actor,
      { origin: await requestOrigin(), idempotencyKey: text(form, "submissionId") },
    );
  } catch (error) {
    if (!isDomainError(error)) throw error;
    const fields = Object.fromEntries(
      (error.fields ?? []).map((issue) => [issue.path, issue.code]),
    ) as Partial<Record<PharmacyField, string>>;
    return { error: error.code, fields };
  }
  revalidatePath("/settings/pharmacy");
  revalidatePath("/settings/launch");
  return { done: true, confirmed };
}
