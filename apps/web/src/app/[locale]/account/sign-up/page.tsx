import { CUSTOMER_PASSWORD_MIN, customerAuthMode } from "@igs/auth";
import { getTranslations } from "next-intl/server";

import { AccountPage } from "../../../../components/account/account-page";
import { AppAuthRegister } from "../../../../components/account/app-auth";
import { SignUpForm } from "../../../../components/account/sign-up-form";
import { StorefrontFrame } from "../../../../components/storefront-frame";
import { afterSignInPath } from "../../../../early-access";
import { currentStorefrontGate } from "../../../../launch-gate";
import { accountLocale, accountMetadata } from "../../../../server/account";

interface Props {
  readonly params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Props) {
  return accountMetadata((await params).locale, "signUpTitle");
}

/**
 * Create a customer account (igs-pharma#115, D-044); 404 while the feature flag is off. With
 * `CUSTOMER_AUTH_MODE=app-auth`: the address is confirmed with an e-mail code, then a passkey is offered;
 * while the shop is closed the new customer goes on through the pass route (`afterSignInPath`).
 */
export default async function SignUpPage({ params }: Props) {
  const locale = accountLocale((await params).locale);
  const t = await getTranslations({ locale, namespace: "account" });
  const gated = (await currentStorefrontGate()).closed;
  return (
    <StorefrontFrame locale={locale} path="/account/sign-up">
      <AccountPage title={t("signUpTitle")} intro={t("signUpIntro")}>
        {customerAuthMode() === "app-auth" ? (
          <AppAuthRegister
            locale={locale}
            returnTo={afterSignInPath(`/${locale}/account`, gated)}
          />
        ) : (
          <SignUpForm locale={locale} passwordMin={CUSTOMER_PASSWORD_MIN} />
        )}
      </AccountPage>
    </StorefrontFrame>
  );
}
