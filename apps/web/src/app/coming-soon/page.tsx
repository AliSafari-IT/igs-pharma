import { locales } from "@igs/i18n";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";

import { BrandLogo } from "../../components/brand";
import { RETURN_HEADER, guestPreviewEnabled, lookAroundHref } from "../../preview";

/**
 * The "Opening soon" page, in Dutch, French, German and English (igs-pharma#46). The proxy shows it
 * once a week before the preview (`preview.ts`), and for the pages the preview keeps closed. Unless
 * `GUEST_PREVIEW=off`, each language block links to the page the visitor asked for, in that language:
 * anyone may look around, as a guest or signed in; ordering is not possible yet.
 */
export default async function ComingSoonPage() {
  const preview = guestPreviewEnabled();
  const returnPath = (await headers()).get(RETURN_HEADER);
  const blocks = await Promise.all(
    locales.map(async (locale) => ({
      locale,
      t: await getTranslations({ locale, namespace: "comingSoon" }),
    })),
  );

  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-xl rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] p-8 shadow-sm sm:p-12">
        <h1 className="flex justify-center">
          <BrandLogo width={220} alt="IGS-Pharma · Pharmacie Laaroussi" />
        </h1>
        <div className="mt-8 divide-y divide-[var(--color-border)]">
          {blocks.map(({ locale, t }) => (
            <section key={locale} lang={locale} className="py-5 first:pt-0 last:pb-0">
              <h2 className="font-display text-xl text-[var(--color-text)]">{t("title")}</h2>
              <p className="mt-1 text-[var(--color-text-subtle)]">{t("body")}</p>
              {preview ? (
                <>
                  <p className="mt-2 text-sm text-[var(--color-text-subtle)]">{t("previewNote")}</p>
                  <p className="mt-2">
                    <a
                      href={lookAroundHref(returnPath, locale)}
                      hrefLang={locale}
                      rel="nofollow"
                      data-testid={`preview-link-${locale}`}
                      className="font-semibold text-[var(--color-primary)] underline underline-offset-2"
                    >
                      {t("previewLink")}
                    </a>
                  </p>
                </>
              ) : null}
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
