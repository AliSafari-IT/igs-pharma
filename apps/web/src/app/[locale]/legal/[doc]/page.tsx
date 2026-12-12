import { fillPlaceholders, isLegalDocument } from "@igs/config";
import { LEGAL_DEFAULTS, type PublicLegalText, getPublicLegalText } from "@igs/module-pharmacy";
import { logger } from "@igs/observability/logger";
import { Link, RichText } from "@igs/ui";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { StorefrontFrame } from "../../../../components/storefront-frame";
import { ensureKernelConfigured } from "../../../../server/kernel";
import { pharmacyIdentity } from "../../../../server/pharmacy";
import { STOREFRONT_ACTOR, localeOf } from "../../../../server/storefront";

interface Props {
  readonly params: Promise<{ locale: string; doc: string }>;
}

export async function generateMetadata({ params }: Props) {
  const { locale: rawLocale, doc } = await params;
  const locale = localeOf(rawLocale);
  if (!locale || !isLegalDocument(doc)) return {};
  const t = await getTranslations({ locale, namespace: "storefront" });
  return { title: `${t(doc)} · IGS-Pharma` };
}

/**
 * Terms, privacy and cookies (igs-pharma#104) in the shopper's language: the version the owner
 * published on the back-office's "Legal texts" page, with the pharmacy's details filled in. Until a
 * version is published the built-in draft is shown, marked as a draft (`legal-pending`). A database
 * that cannot be read shows the draft too (never an error page for a page the law requires).
 * Launch: `LAUNCH_DECISIONS.legalTexts` in `packages/config/src/launch.ts` stays `"pending"` until
 * counsel approved the published texts (igs-pharma#238 items 3.1–3.3, 5.6).
 */
export default async function LegalPage({ params }: Props) {
  const { locale: rawLocale, doc } = await params;
  const locale = localeOf(rawLocale);
  if (!locale || !isLegalDocument(doc)) notFound();
  const t = await getTranslations({ locale, namespace: "storefront" });

  let text: PublicLegalText;
  try {
    await ensureKernelConfigured();
    text = await getPublicLegalText({ document: doc, locale }, STOREFRONT_ACTOR);
  } catch (error) {
    logger.error(
      { event: "storefront.legal_text_unavailable", document: doc, err: error },
      "the legal text could not be read; showing the built-in draft",
    );
    text = { body: LEGAL_DEFAULTS[doc][locale], version: null, publishedAt: null };
  }
  const identity = await pharmacyIdentity();
  const date = text.publishedAt
    ? new Intl.DateTimeFormat(`${locale}-BE`, {
        dateStyle: "long",
        timeZone: "Europe/Brussels",
      }).format(text.publishedAt)
    : null;

  return (
    <StorefrontFrame locale={locale} path={`/legal/${doc}`}>
      <article className="flex flex-col gap-4">
        <h1 className="font-display text-3xl font-medium text-[var(--color-primary)]">{t(doc)}</h1>
        {text.version !== null && date ? (
          <p className="text-sm text-[var(--color-text-subtle)]" data-testid="legal-version">
            {t("legalVersion", { version: text.version, date })}
          </p>
        ) : (
          <p
            role="note"
            data-testid="legal-pending"
            className="max-w-prose rounded-[var(--radius-sm)] bg-[var(--color-accent)] px-3 py-2 text-sm font-semibold text-[var(--color-text)]"
          >
            {t("legalPending")}
          </p>
        )}
        <RichText
          source={fillPlaceholders(text.body, identity, locale)}
          resolveHref={(href) => (href.startsWith("/") ? `/${locale}${href}` : href)}
          tocTitle={t("legalContents")}
        />
        <p className="mt-6">
          <Link href={`/${locale}`} className="inline-flex min-h-[44px] items-center">
            {t("legalBack")}
          </Link>
        </p>
      </article>
    </StorefrontFrame>
  );
}
