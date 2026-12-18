import {
  type ConsentPurpose,
  type DsrType,
  type OwnDsr,
  SELF_DSR_TYPES,
  getOwnConsents,
  listOwnDsr,
} from "@igs/module-privacy";
import { Alert, Button, Link } from "@igs/ui";
import { getTranslations } from "next-intl/server";

import { AccountShell } from "../../../../components/account/account-shell";
import { ResultAlert } from "../../../../components/account/result-alert";
import { resultOf } from "../../../../lib/account-area";
import { accountLocale, accountMetadata } from "../../../../server/account";
import { requireCustomer } from "../../../../server/customer";
import { requestData, saveConsent } from "../actions";

interface Props {
  readonly params: Promise<{ locale: string }>;
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const PURPOSE_LABEL: Readonly<Record<ConsentPurpose, string>> = {
  marketing_email: "consentMarketing",
  analytics_cookies: "consentAnalytics",
};

/** Each request a customer can file here (GDPR art. 15–21): its button, hint and list label. */
const REQUEST_TEXT: Readonly<Record<DsrType, { button: string; hint: string; type: string }>> = {
  access: { button: "requestAccess", hint: "hintAccess", type: "typeAccess" },
  erasure: { button: "requestErasure", hint: "hintErasure", type: "typeErasure" },
  rectification: {
    button: "requestRectification",
    hint: "hintRectification",
    type: "typeRectification",
  },
  restriction: { button: "requestRestriction", hint: "hintRestriction", type: "typeRestriction" },
  objection: { button: "requestObjection", hint: "hintObjection", type: "typeObjection" },
};

/** The Belgian supervisory authority (GDPR art. 77): where a complaint can go. */
const AUTHORITY_URL = "https://www.dataprotectionauthority.be";

const STATUS_LABEL: Readonly<Record<OwnDsr["status"], string>> = {
  received: "statusReceived",
  in_progress: "statusInProgress",
  completed: "statusCompleted",
  rejected: "statusRejected",
};

export async function generateMetadata({ params }: Props) {
  return accountMetadata((await params).locale, "privacyTitle");
}

/**
 * My privacy (igs-pharma#115 PR C, D-044): consent choices; "Download my data" (art. 15(3), 20: an
 * instant JSON copy of the account, `/api/account/data-export`); the requests a customer can file
 * (access, erasure, rectification, restriction, objection), which the pharmacy handles by hand
 * within one month; and where to complain (the Belgian Data Protection Authority, art. 77). The
 * wording is a placeholder until counsel supplies the real text.
 */
export default async function PrivacyPage({ params, searchParams }: Props) {
  const locale = accountLocale((await params).locale);
  const session = await requireCustomer(locale, "/account/privacy");
  const t = await getTranslations({ locale, namespace: "account" });
  const [consents, requests] = await Promise.all([
    getOwnConsents({}, session.actor),
    listOwnDsr({}, session.actor),
  ]);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "Europe/Brussels" });
  const hidden = <input type="hidden" name="locale" value={locale} />;

  return (
    <AccountShell
      locale={locale}
      section="privacy"
      title={t("privacyTitle")}
      intro={t("privacyIntro")}
    >
      <ResultAlert locale={locale} result={resultOf(await searchParams)} />

      <section aria-labelledby="consents-heading" className="flex flex-col gap-3">
        <h2 id="consents-heading" className="font-display text-xl font-medium">
          {t("consentsTitle")}
        </h2>
        <ul className="flex flex-col gap-3">
          {consents.purposes.map(({ purpose, current }) => {
            const given = current?.granted === true;
            return (
              <li
                key={purpose}
                data-testid={`consent-${purpose}`}
                className="flex flex-wrap items-center justify-between gap-3"
              >
                <span>
                  <span className="font-medium">{t(PURPOSE_LABEL[purpose])}</span>
                  {": "}
                  <span>{t(given ? "consentGiven" : "consentNotGiven")}</span>
                </span>
                <form action={saveConsent}>
                  {hidden}
                  <input type="hidden" name="purpose" value={purpose} />
                  <input type="hidden" name="granted" value={given ? "false" : "true"} />
                  <Button type="submit" variant="secondary">
                    {t(given ? "consentWithdraw" : "consentGive")}
                  </Button>
                </form>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="export-heading" className="flex flex-col gap-3">
        <h2 id="export-heading" className="font-display text-xl font-medium">
          {t("exportTitle")}
        </h2>
        <p>{t("exportIntro")}</p>
        <div>
          <Button asChild variant="secondary">
            <a
              href={`/api/account/data-export?locale=${locale}`}
              download
              data-testid="data-export"
            >
              {t("exportButton")}
            </a>
          </Button>
        </div>
      </section>

      <section aria-labelledby="data-heading" className="flex flex-col gap-3">
        <h2 id="data-heading" className="font-display text-xl font-medium">
          {t("dataTitle")}
        </h2>
        <p>{t("dataIntro")}</p>
        <p className="text-sm text-[var(--color-text-subtle)]">{t("erasureNote")}</p>
        <ul className="flex flex-col gap-4">
          {SELF_DSR_TYPES.map((type) => (
            <li key={type} className="flex flex-col items-start gap-1">
              <form action={requestData}>
                {hidden}
                <input type="hidden" name="type" value={type} />
                <Button
                  type="submit"
                  variant={type === "erasure" ? "danger" : "secondary"}
                  data-testid={`request-${type}`}
                >
                  {t(REQUEST_TEXT[type].button)}
                </Button>
              </form>
              <p className="text-sm text-[var(--color-text-subtle)]">
                {t(REQUEST_TEXT[type].hint)}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="requests-heading" className="flex flex-col gap-3">
        <h2 id="requests-heading" className="font-display text-xl font-medium">
          {t("requestsTitle")}
        </h2>
        {requests.length === 0 ? (
          <p>{t("noRequests")}</p>
        ) : (
          <ul className="flex flex-col gap-2" data-testid="dsr-list">
            {requests.map((request) => (
              <li key={request.id}>
                <span className="font-medium">{t(REQUEST_TEXT[request.type].type)}</span>
                {" · "}
                {t(STATUS_LABEL[request.status])}
                {request.closedAt ? null : ` · ${t("dueOn", { date: date.format(request.dueAt) })}`}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="complaint-heading" className="flex flex-col gap-3">
        <h2 id="complaint-heading" className="font-display text-xl font-medium">
          {t("complaintTitle")}
        </h2>
        <p>{t("complaintBody")}</p>
        <p>
          <Link href={AUTHORITY_URL}>{t("complaintLink")}</Link>
        </p>
      </section>

      <Alert variant="info" title={t("legalPlaceholder")} />
    </AccountShell>
  );
}
