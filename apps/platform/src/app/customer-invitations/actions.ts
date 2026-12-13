"use server";

import type { ResolvedActor } from "@igs/auth";
import { getKernelRuntime, isDomainError } from "@igs/kernel";
import {
  cancelFieldIntake,
  consumeRateLimit,
  registerFieldIntake,
  resendFieldIntake,
} from "@igs/module-identity";
import { revalidatePath } from "next/cache";

import {
  type IntakeLocale,
  isIntakeLocale,
  signUpPath,
} from "../../components/field-intake-labels";
import { requestOrigin, requireStaffActor } from "../../server/actor";
import { ensureKernelConfigured } from "../../server/kernel";
import { storefrontUrl } from "../../server/storefront-url";

/** The answer of every Customer invitations action. */
export interface FieldIntakeActionState {
  readonly error?: string;
  readonly outcome?: "invited" | "renewed" | "existing";
  /** Advances on every success, so the form can reset itself. */
  readonly doneAt?: number;
}

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/**
 * The storefront's sign-up link in the person's language, or `null` without `STOREFRONT_URL`: then
 * nothing is sent, since an invitation without its link is no invitation. Whether the storefront
 * itself has customer accounts switched on is its own setting, which the back-office cannot read.
 */
const linksFor = (locale: IntakeLocale) => {
  const link = storefrontUrl(signUpPath(locale));
  return link ? { link } : null;
};

/** Counts one send against the actor's hourly budget (the form and Send again share it). */
const withinBudget = (actor: ResolvedActor) =>
  consumeRateLimit(
    getKernelRuntime().db,
    `igs:field-intake:user:${actor.id}`,
    INTAKE_LIMIT,
    new Date(),
  );

/** At most this many invitations per staff member and hour, so the form sends no bulk mail. */
const INTAKE_LIMIT = { windowSeconds: 60 * 60, max: 30 } as const;

const ok = (revalidate = true) => {
  if (revalidate) revalidatePath("/customer-invitations");
};

/** Invites someone to create their webshop account (field intake). */
export async function registerIntake(
  _previous: FieldIntakeActionState,
  form: FormData,
): Promise<FieldIntakeActionState> {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const locale = text(form, "locale");
  if (!isIntakeLocale(locale)) return { error: "kernel.invalid_input" };
  const links = linksFor(locale);
  if (!links) return { error: "identity.field_intake.storefront_missing" };
  if (!(await withinBudget(actor))) return { error: "identity.field_intake.rate_limited" };
  try {
    const { outcome } = await registerFieldIntake(
      { email: text(form, "email"), locale, note: text(form, "note"), ...links },
      actor,
      { origin: await requestOrigin(), idempotencyKey: text(form, "submissionId") },
    );
    ok();
    return { outcome, doneAt: Date.now() };
  } catch (error) {
    if (!isDomainError(error)) throw error;
    return { error: error.code };
  }
}

/**
 * Sends an open or expired invitation again (counted against the same hourly budget as the form), or
 * cancels an open one (never counted: it sends nothing). One row of the list.
 */
export async function changeIntake(
  _previous: FieldIntakeActionState,
  form: FormData,
): Promise<FieldIntakeActionState> {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const intent = text(form, "intent");
  const intakeId = text(form, "intakeId");
  const locale = text(form, "locale");
  const options = {
    origin: await requestOrigin(),
    idempotencyKey: text(form, "submissionId"),
  };
  try {
    if (intent === "resend" && isIntakeLocale(locale)) {
      const links = linksFor(locale);
      if (!links) return { error: "identity.field_intake.storefront_missing" };
      if (!(await withinBudget(actor))) return { error: "identity.field_intake.rate_limited" };
      await resendFieldIntake({ intakeId, ...links }, actor, options);
    } else if (intent === "cancel") {
      await cancelFieldIntake({ intakeId }, actor, options);
    } else {
      return { error: "kernel.invalid_input" };
    }
  } catch (error) {
    if (!isDomainError(error)) throw error;
    return { error: error.code };
  }
  ok();
  return { doneAt: Date.now() };
}
