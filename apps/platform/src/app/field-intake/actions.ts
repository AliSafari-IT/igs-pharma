"use server";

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
  earlyAccessPath,
  isIntakeLocale,
  signUpPath,
} from "../../components/field-intake-labels";
import { requestOrigin, requireStaffActor } from "../../server/actor";
import { ensureKernelConfigured } from "../../server/kernel";
import { storefrontUrl } from "../../server/storefront-url";

/** The answer of every Field intake action. */
export interface FieldIntakeActionState {
  readonly error?: string;
  readonly outcome?: "invited" | "renewed" | "existing";
  /** Whether the submit that succeeded asked for early access (for the message). */
  readonly earlyAccess?: boolean;
  /** Advances on every success, so the form can reset itself. */
  readonly doneAt?: number;
}

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/** The storefront links in the person's language (none without `STOREFRONT_URL`). */
const linksFor = (locale: IntakeLocale) => {
  const link = storefrontUrl(signUpPath(locale));
  const earlyAccessLink = storefrontUrl(earlyAccessPath(locale));
  return { ...(link ? { link } : {}), ...(earlyAccessLink ? { earlyAccessLink } : {}) };
};

/** At most this many invitations per staff member and hour, so the form sends no bulk mail. */
const INTAKE_LIMIT = { windowSeconds: 60 * 60, max: 30 } as const;

const ok = (revalidate = true) => {
  if (revalidate) revalidatePath("/field-intake");
};

/**
 * Invites someone to create their webshop account (field intake). With "early access" ticked the
 * command needs the actor's fresh passkey check (`identity.fresh_mfa_required`): the form asks for the
 * passkey and submits the SAME form again (same `submissionId`, so one invitation).
 */
export async function registerIntake(
  _previous: FieldIntakeActionState,
  form: FormData,
): Promise<FieldIntakeActionState> {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const locale = text(form, "locale");
  if (!isIntakeLocale(locale)) return { error: "kernel.invalid_input" };
  const earlyAccess = text(form, "earlyAccess") === "on";
  const allowed = await consumeRateLimit(
    getKernelRuntime().db,
    `igs:field-intake:user:${actor.id}`,
    INTAKE_LIMIT,
    new Date(),
  );
  if (!allowed) return { error: "identity.field_intake.rate_limited" };
  try {
    const { outcome } = await registerFieldIntake(
      {
        email: text(form, "email"),
        locale,
        note: text(form, "note"),
        earlyAccess,
        ...linksFor(locale),
      },
      actor,
      { origin: await requestOrigin(), idempotencyKey: text(form, "submissionId") },
    );
    ok();
    return { outcome, earlyAccess, doneAt: Date.now() };
  } catch (error) {
    if (!isDomainError(error)) throw error;
    return { error: error.code };
  }
}

/** Sends an open or expired invitation again, or cancels an open one (one row of the list). */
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
      await resendFieldIntake({ intakeId, ...linksFor(locale) }, actor, options);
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
