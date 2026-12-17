import { isDomainError } from "@igs/kernel";
import { type CampaignView, getCampaign } from "@igs/module-messaging";
import { PERMISSIONS, hasPermission } from "@igs/rbac";
import { Alert, Badge, Container, Link, Stack } from "@igs/ui";

import { EmailCampaignCancel } from "../../../../components/email-campaign-cancel";
import {
  AUDIENCE_LABELS,
  CAMPAIGN_STATUS_BADGE,
  CAMPAIGN_STATUS_LABELS,
  CATEGORY_LABELS,
  SKIP_REASON_LABELS,
  emailErrorMessage,
} from "../../../../components/email-labels";
import { PageHeader } from "../../../../components/page-header";
import { formatMoment } from "../../../../components/privacy-labels";
import { requestOrigin, requireStaffActor } from "../../../../server/actor";
import { ensureKernelConfigured } from "../../../../server/kernel";

export const metadata = { title: "Send · IGS-Pharma Platform" };

/**
 * One send (igs-pharma#298): to whom, when, and how far it got. A scheduled send can be cancelled
 * and a running one stopped. Who got it is not listed: the counts are enough here, and each mail's
 * record stays with the customer.
 */
export default async function CampaignPage({
  params,
  searchParams,
}: {
  readonly params: Promise<{ id: string }>;
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const { id } = await params;
  const created = Boolean((await searchParams)["created"]);
  let view: CampaignView | null = null;
  let error: string | null = null;
  try {
    view = await getCampaign({ id }, actor, { origin: await requestOrigin() });
  } catch (e) {
    if (!isDomainError(e)) throw e;
    error = e.code;
  }
  const canSend = hasPermission(actor.roles, PERMISSIONS.messaging.campaignsSend);
  const open = view && (view.status === "scheduled" || view.status === "sending");
  const done = view ? view.counts.sent + view.counts.skipped + view.counts.failed : 0;
  const share = view && view.recipients > 0 ? Math.round((done / view.recipients) * 100) : 0;

  return (
    <Container asChild size="md">
      <main className="py-10 [overflow-wrap:anywhere]">
        <Stack gap={6}>
          <PageHeader
            back={{ href: "/emails", label: "All e-mails" }}
            title={view ? view.templateName : "Send"}
            action={
              view ? (
                <Badge variant={CAMPAIGN_STATUS_BADGE[view.status] ?? "neutral"}>
                  {CAMPAIGN_STATUS_LABELS[view.status] ?? view.status}
                </Badge>
              ) : null
            }
          />
          {error || !view ? (
            <Alert variant="error" title="You can't see this send">
              {emailErrorMessage(error ?? undefined)}
            </Alert>
          ) : (
            <>
              {created ? (
                <Alert
                  variant="success"
                  title={view.status === "scheduled" ? "Scheduled" : "On its way"}
                >
                  {view.status === "scheduled"
                    ? `It goes out on ${formatMoment(view.scheduledAt)}. You can cancel it until then.`
                    : "The e-mails go out in the next minutes. Reload this page to follow it."}
                </Alert>
              ) : null}
              <dl className="grid gap-x-6 gap-y-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4 sm:grid-cols-[auto_1fr]">
                <dt className="font-semibold">E-mail</dt>
                <dd>
                  <Link href={`/emails/templates/${view.templateId}`}>{view.templateName}</Link> (
                  {CATEGORY_LABELS[view.category]})
                </dd>
                <dt className="font-semibold">To</dt>
                <dd>
                  {AUDIENCE_LABELS[view.audience]}: {view.recipients}{" "}
                  {view.recipients === 1 ? "customer" : "customers"}
                  {view.unknownAddresses > 0
                    ? ` (${view.unknownAddresses} unknown address${view.unknownAddresses === 1 ? "" : "es"} skipped)`
                    : ""}
                </dd>
                <dt className="font-semibold">
                  {view.status === "scheduled" ? "Goes out" : "Made"}
                </dt>
                <dd>
                  {formatMoment(view.status === "scheduled" ? view.scheduledAt : view.createdAt)}
                </dd>
                {view.finishedAt ? (
                  <>
                    <dt className="font-semibold">
                      {view.status === "cancelled" ? "Cancelled" : "Finished"}
                    </dt>
                    <dd>{formatMoment(view.finishedAt)}</dd>
                  </>
                ) : null}
              </dl>

              <section aria-labelledby="progress" className="grid gap-3">
                <h2 id="progress" className="font-display text-2xl font-semibold">
                  Progress
                </h2>
                <progress
                  max={100}
                  value={share}
                  aria-label="Share of the e-mails handled"
                  className="h-3 w-full overflow-hidden rounded-full [&::-moz-progress-bar]:bg-[var(--color-primary)] [&::-webkit-progress-bar]:bg-[var(--color-border)] [&::-webkit-progress-value]:bg-[var(--color-primary)]"
                >
                  {share}%
                </progress>
                <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  {[
                    ["Sent", view.counts.sent],
                    ["Waiting", view.counts.pending],
                    ["Skipped", view.counts.skipped],
                    ["Failed", view.counts.failed],
                  ].map(([label, value]) => (
                    <div
                      key={label}
                      className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-3"
                    >
                      <dt className="text-sm text-[var(--color-text-subtle)]">{label}</dt>
                      <dd className="font-display text-2xl font-semibold tabular-nums">{value}</dd>
                    </div>
                  ))}
                </dl>
                {Object.keys(view.skipReasons).length > 0 ? (
                  <ul className="list-disc pl-6 text-sm text-[var(--color-text-subtle)]">
                    {Object.entries(view.skipReasons).map(([reason, n]) => (
                      <li key={reason}>
                        {n} skipped: {SKIP_REASON_LABELS[reason] ?? reason}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {view.counts.failed > 0 ? (
                  <p className="text-sm text-[var(--color-text-subtle)]">
                    A failed e-mail was tried three times; the mail server refused it or could not
                    be reached. Check the address with the customer.
                  </p>
                ) : null}
              </section>

              {open && canSend ? (
                <EmailCampaignCancel id={view.id} running={view.status === "sending"} />
              ) : null}
            </>
          )}
        </Stack>
      </main>
    </Container>
  );
}
