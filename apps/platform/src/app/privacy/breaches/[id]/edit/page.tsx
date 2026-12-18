import { isDomainError } from "@igs/kernel";
import { type BreachView, getBreach } from "@igs/module-privacy";
import { Alert, Container, Link, Stack } from "@igs/ui";

import { BreachForm } from "../../../../../components/breach-form";
import { breachErrorMessage, isoToBrusselsInput } from "../../../../../components/breach-labels";
import { PageHeader } from "../../../../../components/page-header";
import { requireStaffActor } from "../../../../../server/actor";
import { ensureKernelConfigured } from "../../../../../server/kernel";

export const metadata = { title: "Edit data breach · IGS-Pharma Platform" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditBreachPage({
  params,
}: {
  readonly params: Promise<{ id: string }>;
}) {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const { id } = await params;
  let breach: BreachView | null = null;
  let error: string | null = UUID.test(id) ? null : "privacy.breach_not_found";
  if (!error) {
    try {
      breach = await getBreach({ breachId: id }, actor);
    } catch (e) {
      if (!isDomainError(e)) throw e;
      error = e.code;
    }
  }
  const back = { href: `/privacy/breaches/${encodeURIComponent(id)}`, label: "Back to the breach" };
  return (
    <Container asChild size="md">
      <main className="py-10">
        <Stack gap={6}>
          {breach ? null : <Link href="/privacy/breaches">Back to data breaches</Link>}
          {error ? (
            <Alert variant="error" title="You can't edit this breach">
              {breachErrorMessage(error)}
            </Alert>
          ) : null}
          {breach?.status === "closed" ? (
            <Alert variant="error" title="You can't edit this breach">
              {breachErrorMessage("privacy.breach_closed")}
            </Alert>
          ) : null}
          {breach && breach.status !== "closed" ? (
            <>
              <PageHeader title="Edit the facts" back={back} />
              <BreachForm
                breachId={breach.id}
                now={isoToBrusselsInput(new Date())}
                awareLocked={breach.authorityNotifiedAt !== null}
                initial={{
                  title: breach.title,
                  awareAt: isoToBrusselsInput(breach.awareAt),
                  occurredAt: breach.occurredAt ? isoToBrusselsInput(breach.occurredAt) : "",
                  natures: breach.natures,
                  dataCategories: breach.dataCategories,
                  description: breach.description,
                  subjectsApprox: breach.subjectsApprox?.toString() ?? "",
                  recordsApprox: breach.recordsApprox?.toString() ?? "",
                  consequences: breach.consequences ?? "",
                  measures: breach.measures ?? "",
                }}
              />
            </>
          ) : null}
        </Stack>
      </main>
    </Container>
  );
}
