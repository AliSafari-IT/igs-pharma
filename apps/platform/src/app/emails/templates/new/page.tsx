import { DEFAULT_EMAIL_LOOK, emptyEmailTexts } from "@igs/config";
import { listEmailImages } from "@igs/module-messaging";
import { PERMISSIONS, hasPermission } from "@igs/rbac";
import { Alert, Container, Stack } from "@igs/ui";

import {
  type EmailCategoryKey,
  NEW_TEMPLATE_CATEGORIES,
} from "../../../../components/email-labels";
import { EmailTemplateForm } from "../../../../components/email-template-form";
import { PageHeader } from "../../../../components/page-header";
import { requestOrigin, requireStaffActor } from "../../../../server/actor";
import { ensureKernelConfigured } from "../../../../server/kernel";

export const metadata = { title: "New e-mail · IGS-Pharma Platform" };

/** A new e-mail (igs-pharma#298): a service notice, a promotion or a newsletter. */
export default async function NewEmailPage({
  searchParams,
}: {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const asked = (await searchParams)["category"];
  const category: EmailCategoryKey = NEW_TEMPLATE_CATEGORIES.includes(asked as EmailCategoryKey)
    ? (asked as EmailCategoryKey)
    : "service";
  const canEdit = hasPermission(actor.roles, PERMISSIONS.messaging.templatesManage);
  const images = canEdit ? await listEmailImages({}, actor, { origin: await requestOrigin() }) : [];

  return (
    <Container asChild size="lg" className="max-w-[88rem]">
      <main className="py-10">
        <Stack gap={6}>
          <PageHeader
            back={{ href: "/emails", label: "All e-mails" }}
            title="New e-mail"
            description="Write it in Dutch first; the other languages are optional and fall back to Dutch. Save it, send yourself a test, then send it to customers."
          />
          {canEdit ? (
            <EmailTemplateForm
              id={null}
              systemKey={null}
              initial={{
                category,
                name: "",
                enabled: true,
                texts: emptyEmailTexts(),
                look: { ...DEFAULT_EMAIL_LOOK, logoImageId: null },
              }}
              images={images}
              rev={0}
              canEdit
            />
          ) : (
            <Alert variant="error" title="You can't write e-mails">
              Only the owner and the titular pharmacist can write e-mails.
            </Alert>
          )}
        </Stack>
      </main>
    </Container>
  );
}
