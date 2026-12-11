import { isDomainError } from "@igs/kernel";
import { type FieldIntakeList as List, listFieldIntakes } from "@igs/module-identity";
import { PERMISSIONS, hasPermission } from "@igs/rbac";
import { Alert, Container, Stack } from "@igs/ui";

import { FieldIntakeForm } from "../../components/field-intake-form";
import { intakeListParams } from "../../components/field-intake-labels";
import { FieldIntakeList } from "../../components/field-intake-list";
import { identityErrorMessage } from "../../components/identity-labels";
import { PageHeader } from "../../components/page-header";
import { requestOrigin, requireStaffActor } from "../../server/actor";
import { ensureKernelConfigured } from "../../server/kernel";

export const metadata = { title: "Field intake · IGS-Pharma Platform" };

/**
 * Field intake: staff invite someone at the counter or on the phone to create their webshop account.
 * The mail goes in the person's language with a link to sign up; the list shows who signed up, who is
 * still invited and whose invitation expired. Every staff role may use it (`customers.invite`); the
 * owner can also open the shop before launch.
 */
export default async function FieldIntakePage({
  searchParams,
}: {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const { state, limit } = intakeListParams(await searchParams);
  let list: List | null = null;
  let error: string | null = null;
  try {
    // the origin goes into the `kernel.access.denied` entry of a refused visit (igs-pharma#210)
    list = await listFieldIntakes({ limit, ...(state === "all" ? {} : { state }) }, actor, {
      origin: await requestOrigin(),
    });
  } catch (e) {
    if (!isDomainError(e)) throw e;
    error = e.code;
  }

  return (
    <Container asChild size="lg">
      <main className="py-10">
        <Stack gap={8}>
          <PageHeader
            title="Field intake"
            description="Invite someone at the counter or on the phone to create their webshop account. We keep their e-mail address, the language of the mail and your optional note. The address is cleared when they sign up or you cancel; an unanswered invitation is deleted about 13 months after its 30 days ran out, and an ended one 12 months after it ended."
          />
          {error || !list ? (
            <Alert variant="error" title="You can't use field intake">
              {identityErrorMessage(error ?? undefined)}
            </Alert>
          ) : (
            <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
              <FieldIntakeForm
                canGrantEarlyAccess={hasPermission(
                  actor.roles,
                  PERMISSIONS.storefront.earlyAccessManage,
                )}
              />
              <FieldIntakeList
                items={list.items}
                counts={list.counts}
                total={list.total}
                filter={state}
                limit={limit}
              />
            </div>
          )}
        </Stack>
      </main>
    </Container>
  );
}
