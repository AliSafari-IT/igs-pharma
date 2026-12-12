import { getFeatureFlags } from "@igs/config/feature-flags";
import { detailsCompletion, getOwnDetails, showDetailsBanner } from "@igs/module-identity";
import { logger } from "@igs/observability/logger";
import { Button, Container } from "@igs/ui";
import { getTranslations } from "next-intl/server";

import { snoozeBanner } from "../../app/[locale]/account/actions";
import { currentCustomer } from "../../server/customer";

/** The pages where the details are filled in: the banner would only point at the page itself. */
const HIDDEN_ON = ["/account/profile", "/account/addresses"];

interface Props {
  readonly locale: string;
  /** The page's path below the locale, with its query: where "Later" comes back to. */
  readonly path: string;
  /** The header saw a customer session cookie; without one there is nothing to look up. */
  readonly signedIn: boolean;
}

/**
 * "Complete your details" (account-details work): on every storefront page for a signed-in customer
 * whose details checkout needs are missing (a phone number; a primary address while home delivery is
 * on). Shows what is done, links to the first missing step, and "Later" hides it for a week. Never
 * breaks the page: a failed lookup shows nothing.
 */
export async function DetailsBanner({ locale, path, signedIn }: Props) {
  const flags = getFeatureFlags();
  if (!signedIn || !flags.customerAccounts) return null;
  if (HIDDEN_ON.some((hidden) => path === hidden || path.startsWith(`${hidden}?`))) return null;
  const session = await currentCustomer();
  if (!session) return null;
  const options = { addressRequired: flags.homeDelivery, now: new Date() };
  let completion: ReturnType<typeof detailsCompletion>;
  try {
    const details = await getOwnDetails({}, session.actor);
    if (!showDetailsBanner(details, options)) return null;
    completion = detailsCompletion(details, options);
  } catch (error) {
    logger.warn({ event: "storefront.details_banner_failed", err: error }, "details_banner_failed");
    return null;
  }
  const t = await getTranslations({ locale, namespace: "account" });
  const next = completion.missing[0] === "address" ? "/account/addresses" : "/account/profile";
  const done = completion.steps.length - completion.missing.length;

  return (
    <aside
      aria-labelledby="details-banner-title"
      className="border-b border-[var(--color-border)] bg-[var(--color-primary-subtle)]"
      data-testid="details-banner"
    >
      <Container className="flex flex-col gap-3 py-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-1">
          <h2 id="details-banner-title" className="font-display text-lg font-semibold">
            {t("bannerTitle")}
          </h2>
          <p className="text-sm">
            {completion.missing.includes("address") ? t("bannerBodyAddress") : t("bannerBody")}
          </p>
          <p
            className="text-sm text-[var(--color-text-subtle)]"
            data-testid="details-banner-progress"
          >
            {t("bannerProgress", { done, total: completion.steps.length })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="primary">
            <a href={`/${locale}${next}`} data-testid="details-banner-go">
              {t("bannerAction")}
            </a>
          </Button>
          <form action={snoozeBanner}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="path" value={path} />
            <Button type="submit" variant="ghost" data-testid="details-banner-later">
              {t("bannerLater")}
            </Button>
          </form>
        </div>
      </Container>
    </aside>
  );
}
