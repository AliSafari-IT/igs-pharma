"use client";

import { Passkeys, Register, SignIn, SignOut } from "@asafarim/app-auth/react";
import type { ContentLocale } from "@igs/module-catalog";
import { useState } from "react";

import { TermsField } from "./terms-field";

/**
 * The customer sign-in UI with `CUSTOMER_AUTH_MODE=app-auth`: the `@asafarim/app-auth` components
 * (e-mail code and passkeys, in nl/fr/de/en), on the storefront's own `/api/auth/*`. They are unstyled;
 * `app-auth.css` gives their `app-auth-…` classes the storefront's tokens. Every navigation stays on
 * this origin and inside the locale.
 */

interface Props {
  readonly locale: ContentLocale;
}

const links = (locale: ContentLocale) => ({
  signInHref: `/${locale}/account/sign-in`,
  registerHref: `/${locale}/account/sign-up`,
});

interface ReturnProps extends Props {
  /** Where to go once signed in: a storefront path, or the pass route while the shop is closed. */
  readonly returnTo: string;
}

export function AppAuthSignIn({ locale, returnTo }: ReturnProps) {
  return (
    <div data-testid="app-auth-sign-in">
      <SignIn locale={locale} returnTo={returnTo} {...links(locale)} />
    </div>
  );
}

/**
 * The packaged `Register` has no place for a checkbox, so the terms come first and it only shows once
 * they are ticked (igs-pharma#305). That is a check in the browser only: nothing is saved here, and
 * `requireCustomer` asks for the acceptance on the server before the first account page.
 */
export function AppAuthRegister({ locale, returnTo }: ReturnProps) {
  const [accepted, setAccepted] = useState(false);
  return (
    <div className="flex flex-col gap-4" data-testid="app-auth-register">
      <TermsField
        id="sign-up-terms"
        locale={locale}
        checked={accepted}
        onChange={(event) => setAccepted(event.target.checked)}
      />
      {accepted ? <Register locale={locale} returnTo={returnTo} {...links(locale)} /> : null}
    </div>
  );
}

/** List, add, rename and remove passkeys; adding or removing needs a sign-in in the last 10 minutes. */
export function AppAuthPasskeys({ locale }: Props) {
  return (
    <div data-testid="app-auth-passkeys">
      <Passkeys locale={locale} />
    </div>
  );
}

/** Ends every session of this account (all devices), then loads the storefront home signed out. */
export function AppAuthSignOutEverywhere({ locale }: Props) {
  return (
    <div data-testid="app-auth-sign-out-everywhere">
      <SignOut locale={locale} everywhere afterSignOut={`/${locale}`} />
    </div>
  );
}
