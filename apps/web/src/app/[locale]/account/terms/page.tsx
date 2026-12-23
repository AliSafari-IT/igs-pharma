import { customerAuthMode } from "@igs/auth";
import { Alert, Button } from "@igs/ui";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { AccountPage } from "../../../../components/account/account-page";
import { ErrorSummary } from "../../../../components/account/error-summary";
import { SignOutButton } from "../../../../components/account/sign-out-button";
import { TermsField } from "../../../../components/account/terms-field";
import { StorefrontFrame } from "../../../../components/storefront-frame";
import { ACCEPT_TERMS_PATH, safeNext } from "../../../../lib/account-area";
import { accountLocale, accountMetadata } from "../../../../server/account";
import { hasAcceptedTerms, requireSignedInCustomer } from "../../../../server/customer";
import { acceptTerms } from "./actions";

interface Props {
  readonly params: Promise<{ locale: string }>;
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const FIELD_ID = "accept-terms";

export async function generateMetadata({ params }: Props) {
  return accountMetadata((await params).locale, "acceptTermsTitle");
}

/**
 * "Accept the terms" (igs-pharma#305): shown once, before the account pages, to a customer without a
 * saved acceptance (`requireCustomer`). A plain form, so it works without JavaScript. Who does not
 * agree can sign out, and reads where to send a request about their data: refusing the terms never
 * takes away someone's privacy rights.
 */
export default async function AcceptTermsPage({ params, searchParams }: Props) {
  const locale = accountLocale((await params).locale);
  const query = await searchParams;
  const next = safeNext(query["next"]);
  await requireSignedInCustomer(locale, next ?? ACCEPT_TERMS_PATH);
  if (await hasAcceptedTerms()) redirect(`/${locale}${next ?? "/account"}`);
  const t = await getTranslations({ locale, namespace: "account" });
  const required = query["error"] === "required" ? t("termsRequired") : undefined;
  return (
    <StorefrontFrame locale={locale} path={ACCEPT_TERMS_PATH}>
      <AccountPage title={t("acceptTermsTitle")} intro={t("acceptTermsIntro")}>
        <ErrorSummary
          title={t("errorSummaryTitle")}
          items={required ? [{ fieldId: FIELD_ID, message: required }] : []}
        />
        {query["error"] === "failed" ? <Alert variant="error" title={t("requestFailed")} /> : null}
        <form
          action={acceptTerms}
          noValidate
          aria-label={t("acceptTermsTitle")}
          className="flex flex-col items-start gap-4"
        >
          <input type="hidden" name="locale" value={locale} />
          {next ? <input type="hidden" name="next" value={next} /> : null}
          <TermsField id={FIELD_ID} locale={locale} error={required} />
          <Button type="submit" data-testid="accept-terms-submit">
            {t("acceptTermsSubmit")}
          </Button>
        </form>
        <div className="flex flex-col items-start gap-2">
          <p>{t("acceptTermsDecline")}</p>
          <SignOutButton
            locale={locale}
            label={t("signOut")}
            appAuth={customerAuthMode() === "app-auth"}
          />
        </div>
      </AccountPage>
    </StorefrontFrame>
  );
}
