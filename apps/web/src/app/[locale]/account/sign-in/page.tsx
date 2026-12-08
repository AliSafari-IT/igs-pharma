import { customerAuthMode } from "@igs/auth";
import { getTranslations } from "next-intl/server";

import { AccountPage } from "../../../../components/account/account-page";
import { AppAuthSignIn } from "../../../../components/account/app-auth";
import { SignInForm } from "../../../../components/account/sign-in-form";
import { StorefrontFrame } from "../../../../components/storefront-frame";
import { safeNext } from "../../../../lib/account-area";
import { accountLocale, accountMetadata } from "../../../../server/account";

interface Props {
  readonly params: Promise<{ locale: string }>;
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: Props) {
  return accountMetadata((await params).locale, "signInTitle");
}

/**
 * Customer sign-in (igs-pharma#115, D-044); 404 while the feature flag is off. With
 * `CUSTOMER_AUTH_MODE=app-auth`: an e-mail code or a passkey (`@asafarim/app-auth`), no password.
 */
export default async function SignInPage({ params, searchParams }: Props) {
  const locale = accountLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: "account" });
  const next = safeNext((await searchParams)["next"]);
  const appAuth = customerAuthMode() === "app-auth";
  return (
    <StorefrontFrame locale={locale} path="/account/sign-in">
      <AccountPage title={t("signInTitle")} {...(appAuth ? { intro: t("signInIntroCode") } : {})}>
        {appAuth ? (
          <AppAuthSignIn locale={locale} next={next} />
        ) : (
          <SignInForm locale={locale} next={next} />
        )}
      </AccountPage>
    </StorefrontFrame>
  );
}
