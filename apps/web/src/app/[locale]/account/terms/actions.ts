"use server";

import { isDomainError } from "@igs/kernel";
import { acceptOwnTerms } from "@igs/module-identity";
import { redirect } from "next/navigation";

import { ACCEPT_TERMS_PATH, safeNext } from "../../../../lib/account-area";
import { accountLocale } from "../../../../server/account";
import { requestOrigin, requireSignedInCustomer } from "../../../../server/customer";
import { currentTermsVersion } from "../../../../server/legal";

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/**
 * "Accept and continue" (igs-pharma#305): saves the signed-in customer's acceptance of the version
 * published now, then goes on to the page they wanted. The box is checked here again: without
 * JavaScript, or with a hand-made request, nothing else would.
 */
export async function acceptTerms(form: FormData): Promise<void> {
  const locale = accountLocale(text(form, "locale"));
  const next = safeNext(text(form, "next"));
  const session = await requireSignedInCustomer(locale, next ?? ACCEPT_TERMS_PATH);
  const again = (error: "required" | "failed") =>
    `/${locale}${ACCEPT_TERMS_PATH}?${new URLSearchParams({ error, ...(next ? { next } : {}) })}`;
  if (form.get("acceptTerms") !== "on") redirect(again("required"));
  let target = `/${locale}${next ?? "/account"}`;
  try {
    await acceptOwnTerms(
      { termsVersion: await currentTermsVersion(locale), locale },
      session.actor,
      { origin: await requestOrigin() },
    );
  } catch (error) {
    if (!isDomainError(error)) throw error;
    target = again("failed");
  }
  redirect(target);
}
