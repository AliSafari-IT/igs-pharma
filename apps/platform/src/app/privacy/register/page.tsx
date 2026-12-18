import { isDomainError } from "@igs/kernel";
import { type ProcessingActivityView, listProcessingActivities } from "@igs/module-privacy";
import { PERMISSIONS, hasPermission } from "@igs/rbac";
import { Alert, Badge, Button, Container, Link, Stack } from "@igs/ui";

import {
  ART9_LABELS,
  DATA_CATEGORY_LABELS,
  LAWFUL_BASIS_LABELS,
  breachErrorMessage,
} from "../../../components/breach-labels";
import { PageHeader } from "../../../components/page-header";
import { formatDay } from "../../../components/privacy-labels";
import { requireStaffActor } from "../../../server/actor";
import { ensureKernelConfigured } from "../../../server/kernel";
import { controllerLine } from "./controller";

export const metadata = { title: "Processing register · IGS-Pharma Platform" };

interface Props {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * The register of processing activities (GDPR art. 30(1)): what personal data the pharmacy
 * processes, why, on which basis, who receives it and for how long. The Data Protection Authority
 * may ask for it (art. 30(4)): "Download CSV" gives it in one file.
 */
export default async function RegisterPage({ searchParams }: Props) {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const flash = await searchParams;
  const showArchived = first(flash["archived"]) === "show";
  const canManage = hasPermission(actor.roles, PERMISSIONS.privacy.registerManage);

  let activities: readonly ProcessingActivityView[] | null = null;
  let controller = "";
  let error: string | null = null;
  try {
    activities = await listProcessingActivities({ includeArchived: showArchived }, actor);
    controller = await controllerLine(actor);
  } catch (e) {
    if (!isDomainError(e)) throw e;
    error = e.code;
  }

  return (
    <Container asChild size="lg">
      <main className="py-10 [overflow-wrap:anywhere]">
        <Stack gap={6}>
          <PageHeader
            title="Processing register"
            description="What personal data the pharmacy processes, why and on which basis (GDPR art. 30). Keep it up to date when a purpose, a provider or a retention period changes."
            action={
              activities ? (
                <>
                  <Button asChild variant="secondary">
                    <a href="/privacy/register/export" download>
                      Download CSV
                    </a>
                  </Button>
                  {canManage ? (
                    <Button asChild>
                      <a href="/privacy/register/new">Add activity</a>
                    </Button>
                  ) : null}
                </>
              ) : null
            }
          />
          {error ? (
            <Alert variant="error" title="You can't see the register">
              {breachErrorMessage(error)}
            </Alert>
          ) : null}
          {first(flash["saved"]) === "1" ? (
            <Alert variant="success" title="Activity saved" />
          ) : null}
          {first(flash["archived"]) === "1" ? (
            <Alert variant="success" title="Activity archived" />
          ) : null}

          {activities ? (
            <>
              <p>
                <span className="font-semibold">Controller:</span> {controller}.{" "}
                <Link href="/settings/pharmacy">Pharmacy details</Link>
              </p>
              <p>
                {showArchived ? (
                  <Link href="/privacy/register">Hide archived activities</Link>
                ) : (
                  <Link href="/privacy/register?archived=show">Show archived activities</Link>
                )}
              </p>
              <ol className="flex flex-col gap-6">
                {activities.map((a) => (
                  <li
                    key={a.id}
                    className="rounded-[var(--radius-lg)] border border-[var(--color-border)] p-4"
                  >
                    <article aria-labelledby={`activity-${a.id}`} className="flex flex-col gap-3">
                      <header className="flex flex-wrap items-center justify-between gap-2">
                        <h2 id={`activity-${a.id}`} className="font-display text-xl font-semibold">
                          {a.name}
                          {a.archivedAt ? (
                            <Badge variant="neutral" className="ml-2">
                              Archived
                            </Badge>
                          ) : null}
                          {a.art9Condition ? (
                            <Badge variant="amber" className="ml-2">
                              Health data
                            </Badge>
                          ) : null}
                        </h2>
                        {canManage && !a.archivedAt ? (
                          <Link href={`/privacy/register/${a.id}`}>Edit</Link>
                        ) : null}
                      </header>
                      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[max-content_minmax(0,1fr)]">
                        <dt className="font-semibold">Purpose</dt>
                        <dd className="whitespace-pre-line">{a.purpose}</dd>
                        <dt className="font-semibold">Lawful basis</dt>
                        <dd>
                          {LAWFUL_BASIS_LABELS[a.lawfulBasis]}
                          {a.art9Condition ? ` · ${ART9_LABELS[a.art9Condition]}` : ""}
                        </dd>
                        <dt className="font-semibold">Whose data</dt>
                        <dd>{a.dataSubjects}</dd>
                        <dt className="font-semibold">Which data</dt>
                        <dd>{a.dataCategories.map((c) => DATA_CATEGORY_LABELS[c]).join(", ")}</dd>
                        <dt className="font-semibold">Recipients</dt>
                        <dd className="whitespace-pre-line">{a.recipients}</dd>
                        <dt className="font-semibold">Outside the EEA</dt>
                        <dd className="whitespace-pre-line">{a.transfers ?? "None"}</dd>
                        <dt className="font-semibold">Kept</dt>
                        <dd className="whitespace-pre-line">{a.retention}</dd>
                        <dt className="font-semibold">Security</dt>
                        <dd className="whitespace-pre-line">{a.security}</dd>
                        <dt className="font-semibold">Last updated</dt>
                        <dd>{formatDay(a.updatedAt)}</dd>
                      </dl>
                    </article>
                  </li>
                ))}
              </ol>
            </>
          ) : null}
        </Stack>
      </main>
    </Container>
  );
}
