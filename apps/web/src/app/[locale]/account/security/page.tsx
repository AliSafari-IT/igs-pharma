import { CUSTOMER_PASSWORD_MIN, customerAuthMode, isFreshSession } from "@igs/auth";
import { Stack } from "@igs/ui";
import { getTranslations } from "next-intl/server";

import { AccountShell } from "../../../../components/account/account-shell";
import { AppAuthPasskeys, AppAuthSignOutEverywhere } from "../../../../components/account/app-auth";
import { SecurityPanel } from "../../../../components/account/security-panel";
import { accountLocale, accountMetadata } from "../../../../server/account";
import { requireCustomer } from "../../../../server/customer";

interface Props {
  readonly params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Props) {
  return accountMetadata((await params).locale, "securityTitle");
}

/**
 * Security (igs-pharma#115 PR C, D-044): change the password and sign out elsewhere. Changing the
 * password needs a sign-in at most ten minutes old; an older session is asked to sign in again first.
 * With `CUSTOMER_AUTH_MODE=app-auth` there is no password: the passkeys (adding or removing one needs
 * a sign-in in the last ten minutes; app-auth says so on the page) and "sign out everywhere".
 */
export default async function SecurityPage({ params }: Props) {
  const locale = accountLocale((await params).locale);
  const session = await requireCustomer(locale, "/account/security");
  const t = await getTranslations({ locale, namespace: "account" });
  if (customerAuthMode() === "app-auth") {
    return (
      <AccountShell
        locale={locale}
        section="security"
        title={t("securityTitle")}
        intro={t("securityIntroCode")}
      >
        <Stack gap={8}>
          <AppAuthPasskeys locale={locale} />
          <section aria-labelledby="sign-out-everywhere">
            <h2 id="sign-out-everywhere" className="font-display text-xl font-medium">
              {t("signOutEverywhereTitle")}
            </h2>
            <p>{t("signOutEverywhereBody")}</p>
            <AppAuthSignOutEverywhere locale={locale} />
          </section>
        </Stack>
      </AccountShell>
    );
  }
  return (
    <AccountShell
      locale={locale}
      section="security"
      title={t("securityTitle")}
      intro={t("securityIntro")}
    >
      <SecurityPanel
        locale={locale}
        fresh={isFreshSession(session)}
        passwordMin={CUSTOMER_PASSWORD_MIN}
      />
    </AccountShell>
  );
}
