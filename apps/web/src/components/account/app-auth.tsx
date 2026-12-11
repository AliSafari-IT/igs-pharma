"use client";

import { Passkeys, Register, SignIn, SignOut } from "@asafarim/app-auth/react";
import type { ContentLocale } from "@igs/module-catalog";

/**
 * The customer sign-in UI with `CUSTOMER_AUTH_MODE=app-auth`: the `@asafarim/app-auth` components
 * (e-mail code and passkeys, in nl/fr/de/en), on the storefront's own `/api/auth/*`. They are unstyled;
 * `app-auth.css` gives their `app-auth-…` classes the storefront's tokens. Every navigation stays on
 * this origin and inside the locale.
 */

interface Props {
  readonly locale: ContentLocale;
  /** An account page to return to after signing in (`safeNext`), else the account home. */
  readonly next?: string | null | undefined;
}

const links = (locale: ContentLocale) => ({
  signInHref: `/${locale}/account/sign-in`,
  registerHref: `/${locale}/account/sign-up`,
});

export function AppAuthSignIn({ locale, next }: Props) {
  return (
    <div data-testid="app-auth-sign-in">
      <SignIn locale={locale} returnTo={`/${locale}${next ?? "/account"}`} {...links(locale)} />
    </div>
  );
}

export function AppAuthRegister({ locale }: Pick<Props, "locale">) {
  return (
    <div data-testid="app-auth-register">
      <Register locale={locale} returnTo={`/${locale}/account`} {...links(locale)} />
    </div>
  );
}

/** List, add, rename and remove passkeys; adding or removing needs a sign-in in the last 10 minutes. */
export function AppAuthPasskeys({ locale }: Pick<Props, "locale">) {
  return (
    <div data-testid="app-auth-passkeys">
      <Passkeys locale={locale} />
    </div>
  );
}

/** Ends every session of this account (all devices), then loads the storefront home signed out. */
export function AppAuthSignOutEverywhere({ locale }: Pick<Props, "locale">) {
  return (
    <div data-testid="app-auth-sign-out-everywhere">
      <SignOut locale={locale} everywhere afterSignOut={`/${locale}`} />
    </div>
  );
}
