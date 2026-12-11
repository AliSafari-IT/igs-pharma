"use server";

import { syncCustomerAppAuthStatus } from "@igs/auth";
import { isDomainError } from "@igs/kernel";
import { reactivateCustomer, sendCustomerSignInMail, suspendCustomer } from "@igs/module-identity";
import { revalidatePath } from "next/cache";

import { customerSignInPath } from "../../components/customer-labels";
import { requestOrigin, requireStaffActor } from "../../server/actor";
import { ensureKernelConfigured } from "../../server/kernel";
import { storefrontUrl } from "../../server/storefront-url";

/** What a customer action dialog shows after the server answered. */
export interface CustomerActionState {
  readonly error?: string;
  /** What was done, for the confirmation line. */
  readonly done?: "suspended" | "reactivated" | "mailed";
}

const INTENTS = ["suspend", "reactivate", "mail"] as const;
type Intent = (typeof INTENTS)[number];

/**
 * The actions on a customer's page (igs-pharma#279), each one kernel command, authorised and audited
 * there (`customers.manage`). Suspend and reactivate need the acting person's passkey check from the
 * last 10 minutes (`identity.fresh_mfa_required`: the dialog asks for the passkey and submits the SAME
 * form again); `submissionId` is the idempotency key, so a retry applies the change once.
 */
export async function customerAction(
  _previous: CustomerActionState,
  form: FormData,
): Promise<CustomerActionState> {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const field = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value : "";
  };
  const intent = field("intent") as Intent;
  const userId = field("userId");
  if (!INTENTS.includes(intent)) return { error: "kernel.invalid_input" };
  const options = { origin: await requestOrigin(), idempotencyKey: field("submissionId") };
  try {
    if (intent === "mail") {
      const link = storefrontUrl(customerSignInPath(field("locale")));
      if (!link) return { error: "identity.customer_storefront_missing" };
      await sendCustomerSignInMail({ userId, link }, actor, options);
      return { done: "mailed" };
    }
    await (intent === "suspend" ? suspendCustomer : reactivateCustomer)({ userId }, actor, options);
  } catch (error) {
    if (!isDomainError(error)) throw error;
    return { error: error.code };
  }
  // CUSTOMER_AUTH_MODE=app-auth: the app-auth account follows (sessions end, no sign-in code for a
  // suspended account). `loadActor` already refuses a suspended customer; on a failure the owner makes
  // the same change again and the same submission id replays the command, then syncs once more.
  try {
    await syncCustomerAppAuthStatus(userId, intent === "reactivate");
  } catch {
    return { error: "identity.status_sync_incomplete" };
  }
  revalidatePath("/customers");
  revalidatePath(`/customers/${userId}`);
  return { done: intent === "suspend" ? "suspended" : "reactivated" };
}
