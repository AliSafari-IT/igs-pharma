import { customerAuthMode } from "@igs/auth";
import { Alert } from "@igs/ui";
import { getTranslations } from "next-intl/server";

import { AccountPage } from "../../../../components/account/account-page";
import { AppAuthSignIn } from "../../../../components/account/app-auth";
import { SignInForm } from "../../../../components/account/sign-in-form";
import { StorefrontFrame } from "../../../../components/storefront-frame";
import { afterSignInPath } from "../../../../early-access";
import { currentStorefrontGate } from "../../../../launch-gate";
import { safeNext } from "../../../../lib/account-area";
import { accountLocale, accountMetadata } from "../../../../server/account";
import { backOfficeSignInUrl } from "../../../../server/back-office-url";
import { showsStaffMessage } from "../../../../staff-session";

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
 * Staff who land here get a link to the back-office sign-in (`BACK_OFFICE_URL`). While the shop is
 * closed, a successful sign-in goes through the early-access pass route (`afterSignInPath`).
 */
export default async function SignInPage({ params, searchParams }: Props) {
  const locale = accountLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: "account" });
  const query = await searchParams;
  const next = safeNext(query["next"]);
  const staffAccount = showsStaffMessage(query);
  const appAuth = customerAuthMode() === "app-auth";
  const staffUrl = backOfficeSignInUrl();
  // app-auth lands on the account home, the password form on the storefront home, unless `next`
  const destination = `/${locale}${next ?? (appAuth ? "/account" : "")}`;
  const returnTo = afterSignInPath(destination, (await currentStorefrontGate()).closed);
  return (
    <StorefrontFrame locale={locale} path="/account/sign-in">
      <AccountPage title={t("signInTitle")} {...(appAuth ? { intro: t("signInIntroCode") } : {})}>
        {staffAccount ? (
          <Alert
            variant="error"
            role="alert"
            title={t("staffAccountTitle")}
            data-testid="staff-account"
          >
            <p>{t("staffAccountBody")}</p>
            {staffUrl ? (
              <p>
                <a href={staffUrl} className="underline underline-offset-2">
                  {t("staffSignIn")}
                </a>
              </p>
            ) : null}
          </Alert>
        ) : null}
        {appAuth ? (
          <AppAuthSignIn locale={locale} returnTo={returnTo} />
        ) : (
          <SignInForm locale={locale} returnTo={returnTo} />
        )}
        {staffUrl ? (
          <p className="text-sm text-[var(--color-text-subtle)]" data-testid="staff-sign-in">
            {t("staffPrompt")}{" "}
            <a href={staffUrl} className="underline underline-offset-2">
              {t("staffSignIn")}
            </a>
          </p>
        ) : null}
      </AccountPage>
    </StorefrontFrame>
  );
}
