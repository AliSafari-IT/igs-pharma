"use server";

import {
  createStaffAppAuthAccount,
  resetStaffAppAuthSignIn,
  staffAuthMode,
  syncStaffAppAuthStatus,
} from "@igs/auth";
import { authEnv, parseEnvFor } from "@igs/config/env";
import { isDomainError } from "@igs/kernel";
import {
  addStaffMember,
  deletePharmacist,
  deleteUser,
  grantPharmacistRole,
  grantRole,
  reactivatePharmacist,
  reactivateUser,
  resetStaffSignIn,
  revokePharmacistRole,
  revokeRole,
  suspendPharmacist,
  suspendUser,
} from "@igs/module-identity";
import { PHARMACIST_ROLES, ROLE_KEYS, type RoleKey } from "@igs/rbac";
import { revalidatePath } from "next/cache";

import { requestOrigin, requireStaffActor } from "../../server/actor";
import { ensureKernelConfigured } from "../../server/kernel";

/**
 * The Reset sign-in dialog. `link` is shown ONCE, to the owner who asked for it. With
 * STAFF_AUTH_MODE=app-auth (#254) there is no link: `signInUrl` is where the person sets up a new
 * passkey with an e-mail code.
 */
export interface ResetSignInState {
  readonly error?: string;
  readonly link?: string;
  readonly expiresAt?: string;
  readonly signInUrl?: string;
}

/** The enrolment link, the same shape the bootstrap CLI prints (token in the fragment, never logged). */
function enrolmentLink(token: string): string {
  const url = new URL("/enrol", parseEnvFor(authEnv).AUTH_URL);
  url.hash = new URLSearchParams({ token }).toString();
  return url.toString();
}

/**
 * Reset another staff member's sign-in (igs-pharma#90): deletes their passkeys and authenticator
 * apps, signs them out everywhere, and returns a new 15-minute enrolment link for the owner to hand
 * over through a channel they trust.
 */
export async function resetSignIn(
  _previous: ResetSignInState,
  form: FormData,
): Promise<ResetSignInState> {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const userId = form.get("userId");
  let result: { userId: string; token: string; expiresAt: Date };
  try {
    result = await resetStaffSignIn({ userId: typeof userId === "string" ? userId : "" }, actor, {
      origin: await requestOrigin(),
    });
  } catch (error) {
    if (!isDomainError(error)) throw error;
    return { error: error.code };
  }
  if (staffAuthMode() === "app-auth") {
    // the reset is authorised and audited above; now their app-auth passkeys and sessions go too.
    // Repeating it is safe, so a failure asks the owner to try again.
    try {
      await resetStaffAppAuthSignIn(result.userId);
    } catch {
      return { error: "identity.reset_incomplete" };
    }
    revalidatePath("/staff");
    return { signInUrl: new URL("/sign-in", parseEnvFor(authEnv).AUTH_URL).toString() };
  }
  revalidatePath("/staff");
  return { link: enrolmentLink(result.token), expiresAt: result.expiresAt.toISOString() };
}

/** The "Add staff member" dialog (igs-pharma#256): the same outcomes as Reset sign-in. */
export interface AddStaffState extends ResetSignInState {
  readonly email?: string;
}

/**
 * Add a staff member (igs-pharma#256): creates their account with one starting role and returns a
 * 15-minute enrolment link for the owner to hand over, or, with STAFF_AUTH_MODE=app-auth, where they
 * set up a passkey with an e-mail code.
 */
export async function addStaff(_previous: AddStaffState, form: FormData): Promise<AddStaffState> {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const field = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value : "";
  };
  const roleKey = field("roleKey");
  if (!(ROLE_KEYS as readonly string[]).includes(roleKey))
    return { error: "identity.invalid_role" };
  let result: { userId: string; token: string; expiresAt: Date };
  try {
    result = await addStaffMember(
      { email: field("email"), name: field("name"), roleKey: roleKey as RoleKey },
      actor,
      { origin: await requestOrigin() },
    );
  } catch (error) {
    if (!isDomainError(error)) throw error;
    return { error: error.code };
  }
  const email = field("email").trim().toLowerCase();
  revalidatePath("/staff");
  if (staffAuthMode() === "app-auth") {
    try {
      await createStaffAppAuthAccount(result.userId, email);
    } catch {
      return { error: "identity.add_incomplete" };
    }
    return { email, signInUrl: new URL("/sign-in", parseEnvFor(authEnv).AUTH_URL).toString() };
  }
  return {
    email,
    link: enrolmentLink(result.token),
    expiresAt: result.expiresAt.toISOString(),
  };
}

/** The Staff "Access" dialog (igs-pharma#95). */
export interface ChangeAccessState {
  readonly error?: string;
  readonly done?: boolean;
}

const INTENTS = ["grant", "revoke", "suspend", "reactivate", "delete"] as const;
type Intent = (typeof INTENTS)[number];

/**
 * A role grant or revoke, or a suspend, reactivate or delete (igs-pharma#95). Every one needs the
 * acting person's passkey check from the last 10 minutes (`identity.fresh_mfa_required`; the dialog
 * asks for the passkey and submits the SAME form again). The form's `submissionId` is the kernel's
 * idempotency key, so a retry or a double submit applies the change once. Which command family
 * runs follows the target (D-035): a pharmacist role, or an account that holds one, goes through the
 * pharmacist commands; the kernel's permission check still decides who may.
 */
export async function changeAccess(
  _previous: ChangeAccessState,
  form: FormData,
): Promise<ChangeAccessState> {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const field = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value : "";
  };
  const intent = field("intent") as Intent;
  const userId = field("userId");
  const roleKey = field("roleKey") as RoleKey;
  const submissionId = field("submissionId");
  if (!INTENTS.includes(intent)) return { error: "kernel.invalid_input" };
  const options = { origin: await requestOrigin(), idempotencyKey: submissionId };
  const holdsPharmacistRole = field("pharmacist") === "1";
  try {
    if (intent === "grant" || intent === "revoke") {
      if (!ROLE_KEYS.includes(roleKey)) return { error: "kernel.invalid_input" };
      const run = PHARMACIST_ROLES.includes(roleKey)
        ? intent === "grant"
          ? grantPharmacistRole
          : revokePharmacistRole
        : intent === "grant"
          ? grantRole
          : revokeRole;
      await run({ userId, roleKey }, actor, options);
    } else {
      const run = holdsPharmacistRole
        ? { suspend: suspendPharmacist, reactivate: reactivatePharmacist, delete: deletePharmacist }
        : { suspend: suspendUser, reactivate: reactivateUser, delete: deleteUser };
      await run[intent]({ userId }, actor, options);
    }
  } catch (error) {
    if (!isDomainError(error)) throw error;
    return { error: error.code };
  }
  if (staffAuthMode() === "app-auth" && intent !== "grant" && intent !== "revoke") {
    // #254: the app-auth account follows the status (sessions end, no enrolment code for a suspended
    // or deleted account). The actor is refused for any status but active anyway; on a failure the
    // owner tries again, and the same submission id makes the command a replay that syncs once more.
    try {
      await syncStaffAppAuthStatus(userId, intent === "reactivate");
    } catch {
      return { error: "identity.status_sync_incomplete" };
    }
  }
  revalidatePath("/staff");
  return { done: true };
}
