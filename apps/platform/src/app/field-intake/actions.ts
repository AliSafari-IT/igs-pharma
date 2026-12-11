"use server";

import type { ResolvedActor } from "@igs/auth";
import { getKernelRuntime, isDomainError } from "@igs/kernel";
import {
  cancelFieldIntake,
  consumeRateLimit,
  hasFreshMfa,
  registerFieldIntake,
  resendFieldIntake,
} from "@igs/module-identity";
import { PERMISSIONS, hasPermission } from "@igs/rbac";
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
  /** Whether the shop is open for them right now (a confirmed account), for the message. */
  readonly earlyAccessNow?: boolean;
  /** Advances on every success, so the form can reset itself. */
  readonly doneAt?: number;
}

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/**
 * The storefront links in the person's language, or `null` without `STOREFRONT_URL`: then nothing is
 * sent, since an invitation without its link is no invitation. Whether the storefront itself has
 * customer accounts switched on is its own setting, which the back-office cannot read.
 */
const linksFor = (locale: IntakeLocale) => {
  const link = storefrontUrl(signUpPath(locale));
  const earlyAccessLink = storefrontUrl(earlyAccessPath(locale));
  return link && earlyAccessLink ? { link, earlyAccessLink } : null;
};

/**
 * Why a send would be refused before it starts: early access without the right to grant it, or
 * without a fresh passkey check. Checked BEFORE the hourly budget, so a refusal (and the retry after
 * the passkey check) is not counted as an invitation.
 */
const refusedBeforeSend = (actor: ResolvedActor, earlyAccess: boolean): string | null => {
  if (!earlyAccess) return null;
  if (!hasPermission(actor.roles, PERMISSIONS.storefront.earlyAccessManage)) {
    return "kernel.forbidden";
  }
  return hasFreshMfa(actor, new Date()) ? null : "identity.fresh_mfa_required";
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
  const links = linksFor(locale);
  if (!links) return { error: "identity.field_intake.storefront_missing" };
  const refused = refusedBeforeSend(actor, earlyAccess);
  if (refused) return { error: refused };
  if (!(await withinBudget(actor))) return { error: "identity.field_intake.rate_limited" };
  try {
    const { outcome, earlyAccessNow } = await registerFieldIntake(
      {
        email: text(form, "email"),
        locale,
        note: text(form, "note"),
        earlyAccess,
        ...links,
      },
      actor,
      { origin: await requestOrigin(), idempotencyKey: text(form, "submissionId") },
    );
    ok();
    return { outcome, earlyAccess, earlyAccessNow, doneAt: Date.now() };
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
      // the row renews early access only for someone who may grant it
      const renewsEarlyAccess =
        text(form, "earlyAccess") === "1" &&
        hasPermission(actor.roles, PERMISSIONS.storefront.earlyAccessManage);
      const refused = refusedBeforeSend(actor, renewsEarlyAccess);
      if (refused) return { error: refused };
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
