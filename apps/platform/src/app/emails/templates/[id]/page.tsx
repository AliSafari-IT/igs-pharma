import { isDomainError } from "@igs/kernel";
import {
  type EmailImageSummary,
  type TemplateView,
  getTemplate,
  listEmailImages,
} from "@igs/module-messaging";
import { PERMISSIONS, hasPermission } from "@igs/rbac";
import { Alert, Badge, Button, Container, Stack } from "@igs/ui";

import {
  CATEGORY_BADGE,
  CATEGORY_LABELS,
  emailErrorMessage,
} from "../../../../components/email-labels";
import { EmailTemplateActions } from "../../../../components/email-template-actions";
import { EmailTemplateForm } from "../../../../components/email-template-form";
import { PageHeader } from "../../../../components/page-header";
import { requestOrigin, requireStaffActor } from "../../../../server/actor";
import { ensureKernelConfigured } from "../../../../server/kernel";

export const metadata = { title: "E-mail · IGS-Pharma Platform" };

/** One e-mail (igs-pharma#298): edit it, send yourself a test, send it, or archive it. */
export default async function EmailTemplatePage({
  params,
  searchParams,
}: {
  readonly params: Promise<{ id: string }>;
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const { id } = await params;
  const justCreated = Boolean((await searchParams)["saved"]);
  let view: TemplateView | null = null;
  let images: EmailImageSummary[] = [];
  let error: string | null = null;
  try {
    view = await getTemplate({ id }, actor, { origin: await requestOrigin() });
    images = await listEmailImages({}, actor, { origin: await requestOrigin() });
  } catch (e) {
    if (!isDomainError(e)) throw e;
    error = e.code;
  }
  const canEdit = hasPermission(actor.roles, PERMISSIONS.messaging.templatesManage);
  const canSend = hasPermission(actor.roles, PERMISSIONS.messaging.campaignsSend);

  return (
    <Container asChild size="lg" className="max-w-[88rem]">
      <main className="py-10">
        <Stack gap={6}>
          <PageHeader
            back={{ href: "/emails", label: "All e-mails" }}
            title={view?.name ?? "E-mail"}
            action={
              view ? (
                <>
                  <Badge variant={CATEGORY_BADGE[view.category]}>
                    {CATEGORY_LABELS[view.category]}
                  </Badge>
                  {view.archived ? <Badge variant="neutral">Archived</Badge> : null}
                  {canSend && view.category !== "system" && view.enabled && !view.archived ? (
                    <Button asChild>
                      <a href={`/emails/templates/${view.id}/send`} data-testid="email-send-link">
                        Send to customers
                      </a>
                    </Button>
                  ) : null}
                </>
              ) : null
            }
          />
          {error || !view ? (
            <Alert variant="error" title="You can't see this e-mail">
              {emailErrorMessage(error ?? undefined)}
            </Alert>
          ) : (
            <>
              {canEdit && !view.archived ? (
                <EmailTemplateActions id={view.id} isSystem={view.category === "system"} />
              ) : null}
              <EmailTemplateForm
                id={view.id}
                systemKey={view.systemKey}
                initial={{
                  category: view.category,
                  name: view.name,
                  enabled: view.enabled,
                  texts: view.texts,
                  look: view.look,
                }}
                images={images}
                rev={view.rev}
                canEdit={canEdit && !view.archived}
                justCreated={justCreated}
              />
            </>
          )}
        </Stack>
      </main>
    </Container>
  );
}
