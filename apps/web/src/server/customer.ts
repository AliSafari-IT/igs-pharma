import { type CustomerSession, customerSessionIsStaff, resolveCustomerSession } from "@igs/auth";
import type { Origin } from "@igs/kernel";
import { getOwnTermsAcceptances } from "@igs/module-identity";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { ACCEPT_TERMS_PATH } from "../lib/account-area";
import { STAFF_SESSION_PATH } from "../staff-session";
import { ensureKernelConfigured } from "./kernel";

/**
 * The signed-in customer of THIS request (memoised per request with React `cache()`, never across
 * requests), or `null`: no session, a suspended account, or a staff cookie (it never works here).
 */
export const currentCustomer = cache(async (): Promise<CustomerSession | null> => {
  await ensureKernelConfigured();
  return resolveCustomerSession(await headers());
});

/** Whether the signed-in customer has a saved acceptance of the terms (memoised per request). */
export const hasAcceptedTerms = cache(async (): Promise<boolean> => {
  const session = await currentCustomer();
  return session !== null && (await getOwnTermsAcceptances({}, session.actor)).length > 0;
});

/**
 * The signed-in customer, whether or not they accepted the terms: only for the "Accept the terms"
 * page and its action. Signed out goes to the sign-in page; a staff account goes through
 * `STAFF_SESSION_PATH` to the sign-in page with the back-office message.
 */
export async function requireSignedInCustomer(
  locale: string,
  next?: string,
): Promise<CustomerSession> {
  const session = await currentCustomer();
  if (!session) {
    // a staff account signed in here: say so and end that session, never a silent loop back to
    // the sign-in page
    if (await customerSessionIsStaff(await headers())) {
      redirect(`${STAFF_SESSION_PATH}?locale=${encodeURIComponent(locale)}`);
    }
    const query = next ? `?next=${encodeURIComponent(next)}` : "";
    redirect(`/${locale}/account/sign-in${query}`);
  }
  return session;
}

/**
 * The customer for an account page, route or Server Action: signed in (`requireSignedInCustomer`) and
 * with a saved acceptance of the terms (igs-pharma#305). Without one they go to the "Accept the terms"
 * page first and then on to `next`. This is the server-side check of app-auth sign-ups, whose
 * checkbox is in the browser only, and it asks customers from before the checkbox existed once.
 */
export async function requireCustomer(locale: string, next?: string): Promise<CustomerSession> {
  const session = await requireSignedInCustomer(locale, next);
  if (!(await hasAcceptedTerms())) {
    const query = next ? `?next=${encodeURIComponent(next)}` : "";
    redirect(`/${locale}${ACCEPT_TERMS_PATH}${query}`);
  }
  return session;
}

/** The caller's `origin` for the audit port, which hashes it (T-006b); handlers never see it. */
export async function requestOrigin(): Promise<Origin> {
  const h = await headers();
  return {
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined,
    userAgent: h.get("user-agent") ?? undefined,
  };
}
