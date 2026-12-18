import {
  SYSTEM_EMAILS,
  SYSTEM_EMAIL_GROUPS,
  SYSTEM_EMAIL_KEYS,
  isSystemEmailKey,
} from "@igs/config";
import { isDomainError } from "@igs/kernel";
import {
  type AudienceSizes,
  type CampaignSummary,
  type TemplateSummary,
  getAudienceSizes,
  listCampaigns,
  listTemplates,
} from "@igs/module-messaging";
import { PERMISSIONS, hasPermission } from "@igs/rbac";
import { Alert, Badge, Button, Container, EmptyState, Link, Stack } from "@igs/ui";

import {
  AUDIENCE_LABELS,
  CAMPAIGN_STATUS_BADGE,
  CAMPAIGN_STATUS_LABELS,
  CATEGORY_BADGE,
  CATEGORY_HINTS,
  CATEGORY_LABELS,
  type EmailCategoryKey,
  SYSTEM_GROUP_LABELS,
  emailErrorMessage,
} from "../../components/email-labels";
import { PageHeader } from "../../components/page-header";
import { formatMoment } from "../../components/privacy-labels";
import {
  ResponsiveTable,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../components/responsive-table";
import { requestOrigin, requireStaffActor } from "../../server/actor";
import { ensureKernelConfigured } from "../../server/kernel";

export const metadata = { title: "E-mails · IGS-Pharma Platform" };

const GROUPS: readonly EmailCategoryKey[] = ["system", "service", "promotional", "newsletter"];

const specOf = (t: TemplateSummary) =>
  t.systemKey && isSystemEmailKey(t.systemKey) ? SYSTEM_EMAILS[t.systemKey] : null;

/** The automatic mails in the catalogue's order (account first, then orders). */
const catalogueOrder = (t: TemplateSummary) =>
  t.systemKey && isSystemEmailKey(t.systemKey)
    ? SYSTEM_EMAIL_KEYS.indexOf(t.systemKey)
    : SYSTEM_EMAIL_KEYS.length;

/** One e-mail on the page: its name, kind, state, subject and what can be done with it. */
function TemplateCard({
  t,
  canEdit,
  canSend,
}: {
  readonly t: TemplateSummary;
  readonly canEdit: boolean;
  readonly canSend: boolean;
}) {
  const spec = specOf(t);
  return (
    <li
      className="flex flex-col gap-2 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4"
      data-testid="email-template"
      data-system-key={t.systemKey ?? undefined}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/emails/templates/${t.id}`} className="font-semibold">
          {t.name}
        </Link>
        {spec ? null : (
          <Badge variant={CATEGORY_BADGE[t.category]}>{CATEGORY_LABELS[t.category]}</Badge>
        )}
        {t.enabled ? null : <Badge variant="neutral">Off</Badge>}
      </div>
      {spec ? <p className="text-sm">{spec.when}</p> : null}
      <p className="text-sm text-[var(--color-text-subtle)]">{t.subject || "No subject yet"}</p>
      <div className="mt-auto flex flex-wrap gap-4 text-sm">
        <Link href={`/emails/templates/${t.id}`}>{canEdit ? "Edit" : "View"}</Link>
        {canSend && t.category !== "system" && t.enabled ? (
          <Link href={`/emails/templates/${t.id}/send`}>Send…</Link>
        ) : null}
        <span className="text-[var(--color-text-subtle)]">Changed {formatMoment(t.updatedAt)}</span>
      </div>
    </li>
  );
}

/**
 * The back-office e-mail centre (igs-pharma#298): every e-mail the shop sends by itself or on
 * request, by kind, and the latest sends with how far they got. Owner and titular pharmacist.
 */
export default async function EmailsPage({
  searchParams,
}: {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const params = await searchParams;
  const origin = await requestOrigin();
  let templates: TemplateSummary[] = [];
  let campaigns: CampaignSummary[] = [];
  let sizes: AudienceSizes | null = null;
  let error: string | null = null;
  try {
    [templates, campaigns, sizes] = await Promise.all([
      listTemplates({}, actor, { origin }),
      listCampaigns({ limit: 15 }, actor, { origin }),
      getAudienceSizes({}, actor, { origin }),
    ]);
  } catch (e) {
    if (!isDomainError(e)) throw e;
    error = e.code;
  }
  const canEdit = hasPermission(actor.roles, PERMISSIONS.messaging.templatesManage);
  const canSend = hasPermission(actor.roles, PERMISSIONS.messaging.campaignsSend);

  return (
    <Container asChild size="lg">
      <main className="py-10 [overflow-wrap:anywhere]">
        <Stack gap={8}>
          <PageHeader
            title="E-mails"
            description="Every e-mail the shop sends: the automatic ones, like the welcome mail, and the ones you write and send to one customer, a group or everyone."
            action={
              canEdit ? (
                <Button asChild>
                  <a href="/emails/templates/new" data-testid="email-new">
                    New e-mail
                  </a>
                </Button>
              ) : null
            }
          />
          {params["archived"] ? (
            <Alert variant="success" title="Archived">
              The e-mail was archived. Past sends still show it.
            </Alert>
          ) : null}
          {error || !sizes ? (
            <Alert variant="error" title="You can't see the e-mails">
              {emailErrorMessage(error ?? undefined)}
            </Alert>
          ) : (
            <>
              <dl className="grid gap-4 sm:grid-cols-3">
                {[
                  { label: "Active customers", value: sizes.activeCustomers },
                  { label: "Agree to offers by e-mail", value: sizes.marketingOptIn },
                  {
                    label: "Sent in the latest sends",
                    value: campaigns.reduce((n, c) => n + c.counts.sent, 0),
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4"
                  >
                    <dt className="text-sm text-[var(--color-text-subtle)]">{stat.label}</dt>
                    <dd className="font-display text-3xl font-semibold tabular-nums">
                      {stat.value}
                    </dd>
                  </div>
                ))}
              </dl>

              {GROUPS.map((group) => {
                const items = templates.filter((t) => t.category === group);
                if (group === "system" && items.length === 0) return null;
                return (
                  <section key={group} aria-labelledby={`group-${group}`} className="grid gap-3">
                    <div>
                      <h2 id={`group-${group}`} className="font-display text-2xl font-semibold">
                        {CATEGORY_LABELS[group]}
                      </h2>
                      <p className="max-w-prose text-sm text-[var(--color-text-subtle)]">
                        {CATEGORY_HINTS[group]}
                      </p>
                    </div>
                    {group === "system" ? (
                      SYSTEM_EMAIL_GROUPS.map((part) => {
                        const parts = items
                          .filter((t) => (specOf(t)?.group ?? "account") === part)
                          .sort((a, b) => catalogueOrder(a) - catalogueOrder(b));
                        if (parts.length === 0) return null;
                        return (
                          <div key={part} className="grid gap-3">
                            <h3 className="font-display text-lg font-semibold">
                              {SYSTEM_GROUP_LABELS[part]}
                            </h3>
                            <ul className="grid gap-3 md:grid-cols-2">
                              {parts.map((t) => (
                                <TemplateCard
                                  key={t.id}
                                  t={t}
                                  canEdit={canEdit}
                                  canSend={canSend}
                                />
                              ))}
                            </ul>
                          </div>
                        );
                      })
                    ) : items.length === 0 ? (
                      <EmptyState title={`No ${CATEGORY_LABELS[group].toLowerCase()} e-mails yet`}>
                        {canEdit ? (
                          <Link href={`/emails/templates/new?category=${group}`}>Write one</Link>
                        ) : null}
                      </EmptyState>
                    ) : (
                      <ul className="grid gap-3 md:grid-cols-2">
                        {items.map((t) => (
                          <TemplateCard key={t.id} t={t} canEdit={canEdit} canSend={canSend} />
                        ))}
                      </ul>
                    )}
                  </section>
                );
              })}

              <section aria-labelledby="sends" className="grid gap-3">
                <h2 id="sends" className="font-display text-2xl font-semibold">
                  Latest sends
                </h2>
                {campaigns.length === 0 ? (
                  <EmptyState title="Nothing sent yet" />
                ) : (
                  <ResponsiveTable>
                    <caption className="sr-only">The latest sends</caption>
                    <TableHead>
                      <TableRow className="border-b border-[var(--color-border-strong)]">
                        {["E-mail", "To", "Status", "When", "Sent / skipped / failed"].map(
                          (label) => (
                            <TableHeader
                              key={label}
                              scope="col"
                              className="py-2 pr-4 font-semibold last:pr-0"
                            >
                              {label}
                            </TableHeader>
                          ),
                        )}
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {campaigns.map((c) => (
                        <TableRow
                          key={c.id}
                          className="border-b border-[var(--color-border)] align-top"
                          data-testid="email-campaign-row"
                        >
                          <TableCell label="E-mail" className="py-3 pr-4">
                            <Link href={`/emails/campaigns/${c.id}`} className="font-medium">
                              {c.templateName}
                            </Link>
                          </TableCell>
                          <TableCell label="To" className="py-3 pr-4">
                            {AUDIENCE_LABELS[c.audience]} ({c.recipients})
                          </TableCell>
                          <TableCell label="Status" className="py-3 pr-4">
                            <Badge variant={CAMPAIGN_STATUS_BADGE[c.status] ?? "neutral"}>
                              {CAMPAIGN_STATUS_LABELS[c.status] ?? c.status}
                            </Badge>
                          </TableCell>
                          <TableCell label="When" className="py-3 pr-4">
                            {formatMoment(c.status === "scheduled" ? c.scheduledAt : c.createdAt)}
                          </TableCell>
                          <TableCell label="Sent / skipped / failed" className="py-3 tabular-nums">
                            {c.counts.sent} / {c.counts.skipped} / {c.counts.failed}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </ResponsiveTable>
                )}
              </section>
            </>
          )}
        </Stack>
      </main>
    </Container>
  );
}
