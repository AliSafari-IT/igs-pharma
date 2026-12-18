import { isDomainError } from "@igs/kernel";
import { BREACH_STATUSES, type BreachView, getBreach } from "@igs/module-privacy";
import { PERMISSIONS, hasPermission } from "@igs/rbac";
import { Alert, Badge, Button, Container, Link, Stack } from "@igs/ui";

import {
  BREACH_EVENT_LABELS,
  BREACH_EXEMPTION_LABELS,
  BREACH_NATURE_LABELS,
  BREACH_RISK_BADGE,
  BREACH_RISK_LABELS,
  BREACH_RISK_SHORT,
  BREACH_STATUS_BADGE,
  BREACH_STATUS_LABELS,
  DATA_CATEGORY_LABELS,
  GBA_NAME,
  GBA_URL,
  breachErrorMessage,
  hoursLabel,
  isoToBrusselsInput,
} from "../../../../components/breach-labels";
import {
  BreachAssessForm,
  BreachAuthorityForm,
  BreachStatusButtons,
  BreachSubjectsForm,
} from "../../../../components/breach-steps";
import { PageHeader } from "../../../../components/page-header";
import { formatMoment } from "../../../../components/privacy-labels";
import { requireStaffActor } from "../../../../server/actor";
import { ensureKernelConfigured } from "../../../../server/kernel";

export const metadata = { title: "Data breach · IGS-Pharma Platform" };

interface Props {
  readonly params: Promise<{ id: string }>;
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

const FLASH: Readonly<Record<string, string>> = {
  created: "Breach logged",
  saved: "Facts saved",
  assessed: "Assessment saved",
  authority: "Notice to the authority recorded",
  subjects: "Recorded",
};

function Section({
  title,
  children,
}: { readonly title: string; readonly children: React.ReactNode }) {
  const id = `section-${title.toLowerCase().replaceAll(/[^a-z]+/g, "-")}`;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="font-display text-xl font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * One breach: its facts (art. 33(3)), the risk assessment, the 72-hour notice to the Data Protection
 * Authority, the notice to the people concerned (art. 34) and its timeline. The steps appear in the
 * order the law asks for them; closing is refused while one the risk requires is missing.
 */
export default async function BreachPage({ params, searchParams }: Props) {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const { id } = await params;
  const flash = await searchParams;
  const moved = BREACH_STATUSES.find((s) => s === first(flash["moved"]));
  const flashTitle = Object.keys(FLASH).find((key) => first(flash[key]) === "1");
  const canManage = hasPermission(actor.roles, PERMISSIONS.privacy.breachManage);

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
  const now = isoToBrusselsInput(new Date());
  const who = (event: BreachView["events"][number]) =>
    event.actorType === "user" ? (event.actorId === actor.id ? "You" : "Staff member") : "System";
  const open = breach !== null && breach.status !== "closed";
  const editable = open && canManage;

  return (
    <Container asChild size="lg">
      <main className="py-10 [overflow-wrap:anywhere]">
        <Stack gap={8}>
          {breach ? null : <Link href="/privacy/breaches">Back to data breaches</Link>}
          {error ? (
            <Alert variant="error" title="You can't see this breach">
              {breachErrorMessage(error)}
            </Alert>
          ) : null}

          {breach ? (
            <>
              <PageHeader
                title={breach.title}
                back={{ href: "/privacy/breaches", label: "Back to data breaches" }}
                action={
                  <>
                    <Badge variant={BREACH_STATUS_BADGE[breach.status]}>
                      {BREACH_STATUS_LABELS[breach.status]}
                    </Badge>
                    <Badge variant={BREACH_RISK_BADGE[breach.risk]}>
                      {BREACH_RISK_SHORT[breach.risk]}
                    </Badge>
                    {breach.authorityOverdue ? <Badge variant="error">Notice overdue</Badge> : null}
                    {editable ? (
                      <Button asChild variant="secondary">
                        <a href={`/privacy/breaches/${breach.id}/edit`}>Edit the facts</a>
                      </Button>
                    ) : null}
                  </>
                }
              />

              {flashTitle ? <Alert variant="success" title={FLASH[flashTitle] ?? ""} /> : null}
              {moved ? (
                <Alert
                  variant="success"
                  title={`Marked ${BREACH_STATUS_LABELS[moved].toLowerCase()}`}
                />
              ) : null}

              {breach.hoursLeft !== null ? (
                <Alert
                  variant={breach.authorityOverdue ? "error" : "info"}
                  title={`72-hour deadline: ${formatMoment(breach.authorityDueAt)} · ${hoursLabel(breach.hoursLeft)}`}
                >
                  Unless the breach is unlikely to put people at risk, tell the {GBA_NAME} through
                  the notification portal on <a href={GBA_URL}>its website</a> (in Dutch, French or
                  German; the second part follows within 21 days), then record it below.
                </Alert>
              ) : null}

              <Section title="What happened">
                <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[max-content_minmax(0,1fr)]">
                  <dt className="font-semibold">Aware since</dt>
                  <dd>{formatMoment(breach.awareAt)}</dd>
                  <dt className="font-semibold">Happened</dt>
                  <dd>{breach.occurredAt ? formatMoment(breach.occurredAt) : "Not known"}</dd>
                  <dt className="font-semibold">Kind</dt>
                  <dd>
                    <ul>
                      {breach.natures.map((n) => (
                        <li key={n}>{BREACH_NATURE_LABELS[n]}</li>
                      ))}
                    </ul>
                  </dd>
                  <dt className="font-semibold">Data</dt>
                  <dd>{breach.dataCategories.map((c) => DATA_CATEGORY_LABELS[c]).join(", ")}</dd>
                  <dt className="font-semibold">People concerned</dt>
                  <dd>{breach.subjectsApprox ?? "Not known yet"}</dd>
                  <dt className="font-semibold">Records concerned</dt>
                  <dd>{breach.recordsApprox ?? "Not known yet"}</dd>
                  <dt className="font-semibold">Description</dt>
                  <dd className="whitespace-pre-line">{breach.description}</dd>
                  <dt className="font-semibold">Likely consequences</dt>
                  <dd className="whitespace-pre-line">
                    {breach.consequences ?? "Not recorded yet"}
                  </dd>
                  <dt className="font-semibold">Measures</dt>
                  <dd className="whitespace-pre-line">{breach.measures ?? "Not recorded yet"}</dd>
                </dl>
              </Section>

              <Section title="1. Risk to the people concerned">
                {breach.risk !== "unassessed" ? (
                  <p>
                    <span className="font-semibold">{BREACH_RISK_LABELS[breach.risk]}.</span>{" "}
                    <span className="whitespace-pre-line">{breach.riskReason}</span>
                  </p>
                ) : (
                  <p>Not assessed yet.</p>
                )}
                {editable ? (
                  <BreachAssessForm
                    breachId={breach.id}
                    risk={breach.risk}
                    reason={breach.riskReason ?? ""}
                  />
                ) : null}
              </Section>

              <Section title={`2. ${GBA_NAME}`}>
                {breach.authorityNotifiedAt ? (
                  <p>
                    Told on {formatMoment(breach.authorityNotifiedAt)}
                    {breach.authorityReference ? `, reference ${breach.authorityReference}` : ""}.
                    {breach.authorityLate ? (
                      <>
                        {" "}
                        <Badge variant="amber">After 72 hours</Badge>{" "}
                        <span className="whitespace-pre-line">{breach.authorityLateReason}</span>
                      </>
                    ) : (
                      " Within 72 hours."
                    )}
                  </p>
                ) : breach.risk === "unlikely" ? (
                  <p>Not required: the breach is unlikely to result in a risk to people.</p>
                ) : (
                  <>
                    <p>Not told yet.</p>
                    {editable ? (
                      <BreachAuthorityForm
                        breachId={breach.id}
                        now={now}
                        dueAt={isoToBrusselsInput(breach.authorityDueAt)}
                      />
                    ) : null}
                  </>
                )}
              </Section>

              <Section title="3. The people concerned">
                {breach.subjectsNotifiedAt ? (
                  <p>Told on {formatMoment(breach.subjectsNotifiedAt)}.</p>
                ) : breach.subjectsExemption ? (
                  <p>Not told one by one: {BREACH_EXEMPTION_LABELS[breach.subjectsExemption]}.</p>
                ) : breach.needsSubjectNotice ? (
                  <>
                    <p>
                      High risk: tell them without undue delay, in plain words, what happened, the
                      likely consequences, what you did, and who they can contact (GDPR art. 34).
                    </p>
                    {editable ? <BreachSubjectsForm breachId={breach.id} now={now} /> : null}
                  </>
                ) : (
                  <p>Only required when the risk is high.</p>
                )}
              </Section>

              <Section title="4. Status">
                {breach.closedAt ? <p>Closed on {formatMoment(breach.closedAt)}.</p> : null}
                {open && breach.closeBlockers.length > 0 ? (
                  <div>
                    <p>Before it can close:</p>
                    <ul className="list-disc pl-6">
                      {breach.closeBlockers.map((code) => (
                        <li key={code}>{breachErrorMessage(code)}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {editable && breach.nextStatuses.length > 0 ? (
                  <BreachStatusButtons breachId={breach.id} nextStatuses={breach.nextStatuses} />
                ) : null}
              </Section>

              <Section title="Timeline">
                <ol className="flex flex-col gap-3 border-l-2 border-[var(--color-border-strong)] pl-4">
                  {breach.events.map((event) => (
                    <li key={event.id}>
                      <p>
                        <span className="font-semibold">
                          {event.kind === "status" && event.toStatus
                            ? `Marked ${BREACH_STATUS_LABELS[event.toStatus].toLowerCase()}`
                            : event.kind === "assessed" && event.risk
                              ? `Risk assessed: ${BREACH_RISK_SHORT[event.risk].toLowerCase()}`
                              : BREACH_EVENT_LABELS[event.kind]}
                        </span>
                        <span className="text-sm text-[var(--color-text-subtle)]">
                          {" "}
                          · {formatMoment(event.at)} · {who(event)}
                        </span>
                      </p>
                    </li>
                  ))}
                </ol>
              </Section>
            </>
          ) : null}
        </Stack>
      </main>
    </Container>
  );
}
