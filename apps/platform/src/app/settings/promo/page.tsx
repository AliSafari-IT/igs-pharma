import { isDomainError } from "@igs/kernel";
import { type PromoAdminView, getPromoAdmin } from "@igs/module-promo";
import { Alert, Badge, Container, Stack } from "@igs/ui";

import { PageHeader } from "../../../components/page-header";
import { PromoForm } from "../../../components/promo-form";
import { promoErrorMessage } from "../../../components/promo-labels";
import { requireStaffActor } from "../../../server/actor";
import { ensureKernelConfigured } from "../../../server/kernel";

export const metadata = { title: "What's new video · IGS-Pharma Platform" };

/**
 * The webshop's "What's new" promo video (igs-pharma#268): a short clip with a title, text and
 * button that visitors see once per version. Owner and titular pharmacist; off until switched on.
 */
export default async function PromoPage() {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  let view: PromoAdminView | null = null;
  let error: string | null = null;
  try {
    view = await getPromoAdmin({}, actor);
  } catch (e) {
    if (!isDomainError(e)) throw e;
    error = e.code;
  }

  return (
    <Container asChild size="lg">
      <main className="py-10">
        <Stack gap={6}>
          <PageHeader
            back={{ href: "/settings", label: "All settings" }}
            title="What's new video"
            description="A short video with a title, text and button that webshop visitors see once per version, in their own language."
            action={
              view ? (
                <Badge variant={view.enabled ? "success" : "neutral"}>
                  {view.enabled ? "Switched on" : "Not visible"}
                </Badge>
              ) : null
            }
          />
          {error || !view ? (
            <Alert variant="error" title="You can't see this page">
              {promoErrorMessage(error ?? undefined)}
            </Alert>
          ) : (
            <>
              <p className="text-sm text-[var(--color-text-subtle)]">
                Changes reach visitors within 5 minutes: the answer is cached for that long. Even
                after saving, a visitor may still see the old state for a while. The promo never
                shows while the shop is closed to the public.
              </p>
              <PromoForm
                initial={{
                  enabled: view.enabled,
                  startsAt: view.startsAt?.toISOString() ?? null,
                  endsAt: view.endsAt?.toISOString() ?? null,
                  defaultMediaId: view.defaultMediaId,
                  linkUrl: view.linkUrl,
                  texts: view.texts,
                }}
                media={view.media}
                rev={view.rev}
                contentVersion={view.contentVersion}
                isDefault={view.isDefault}
              />
            </>
          )}
        </Stack>
      </main>
    </Container>
  );
}
