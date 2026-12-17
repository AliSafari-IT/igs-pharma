import { needsMarketingConsent } from "@igs/config";
import { isDomainError } from "@igs/kernel";
import {
  type AudienceSizes,
  type TemplateView,
  getAudienceSizes,
  getTemplate,
} from "@igs/module-messaging";
import { Alert, Badge, Container, Stack } from "@igs/ui";

import {
  CATEGORY_BADGE,
  CATEGORY_LABELS,
  emailErrorMessage,
} from "../../../../../components/email-labels";
import { EmailSendForm } from "../../../../../components/email-send-form";
import { PageHeader } from "../../../../../components/page-header";
import { requestOrigin, requireStaffActor } from "../../../../../server/actor";
import { ensureKernelConfigured } from "../../../../../server/kernel";

export const metadata = { title: "Send an e-mail · IGS-Pharma Platform" };

/** Send one e-mail to chosen customers or to everyone, now or later (igs-pharma#298). The owner. */
export default async function SendEmailPage({
  params,
  searchParams,
}: {
  readonly params: Promise<{ id: string }>;
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const { id } = await params;
  const to = (await searchParams)["to"];
  const origin = await requestOrigin();
  let view: TemplateView | null = null;
  let sizes: AudienceSizes | null = null;
  let error: string | null = null;
  try {
    [view, sizes] = await Promise.all([
      getTemplate({ id }, actor, { origin }),
      getAudienceSizes({}, actor, { origin }),
    ]);
  } catch (e) {
    if (!isDomainError(e)) throw e;
    error = e.code;
  }
  const sendable = view && view.category !== "system" && view.enabled && !view.archived;

  return (
    <Container asChild size="md">
      <main className="py-10 [overflow-wrap:anywhere]">
        <Stack gap={6}>
          <PageHeader
            back={{
              href: view ? `/emails/templates/${view.id}` : "/emails",
              label: "Back to the e-mail",
            }}
            title={view ? `Send “${view.name}”` : "Send an e-mail"}
            description="Check who gets it first; nothing is sent until you confirm the number."
            action={
              view ? (
                <Badge variant={CATEGORY_BADGE[view.category]}>
                  {CATEGORY_LABELS[view.category]}
                </Badge>
              ) : null
            }
          />
          {error || !view || !sizes ? (
            <Alert variant="error" title="You can't send this e-mail">
              {emailErrorMessage(error ?? undefined)}
            </Alert>
          ) : !sendable ? (
            <Alert variant="error" title="This e-mail can't be sent">
              {emailErrorMessage("messaging.template_not_sendable")}
            </Alert>
          ) : (
            <EmailSendForm
              templateId={view.id}
              marketing={needsMarketingConsent(view.category)}
              activeCustomers={sizes.activeCustomers}
              marketingOptIn={sizes.marketingOptIn}
              initialAddresses={typeof to === "string" ? to.slice(0, 254) : ""}
            />
          )}
        </Stack>
      </main>
    </Container>
  );
}
