import { isDomainError } from "@igs/kernel";
import { BREACH_STATUSES, type BreachPage, listBreaches } from "@igs/module-privacy";
import { PERMISSIONS, hasPermission } from "@igs/rbac";
import { Alert, Badge, Button, Container, EmptyState, Label, Link, Select, Stack } from "@igs/ui";

import {
  BREACH_RISK_BADGE,
  BREACH_RISK_SHORT,
  BREACH_STATUS_BADGE,
  BREACH_STATUS_LABELS,
  GBA_NAME,
  breachErrorMessage,
  hoursLabel,
} from "../../../components/breach-labels";
import { PageHeader } from "../../../components/page-header";
import { formatMoment } from "../../../components/privacy-labels";
import {
  ResponsiveTable,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../../components/responsive-table";
import { requireStaffActor } from "../../../server/actor";
import { ensureKernelConfigured } from "../../../server/kernel";

export const metadata = { title: "Data breaches · IGS-Pharma Platform" };

const PAGE_SIZE = 25;

interface Props {
  readonly searchParams: Promise<{ status?: string | string[]; page?: string | string[] }>;
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * The breach register (GDPR art. 33(5)): every personal-data breach, notified or not. Open ones
 * first; a breach still waiting for its notice to the authority past 72 hours is marked in red.
 */
export default async function BreachesPage({ searchParams }: Props) {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const params = await searchParams;
  const status = BREACH_STATUSES.find((s) => s === first(params.status));
  const page = Math.max(1, Math.min(10_000, Number.parseInt(first(params.page) ?? "1", 10) || 1));
  const canManage = hasPermission(actor.roles, PERMISSIONS.privacy.breachManage);

  let result: BreachPage | null = null;
  let error: string | null = null;
  try {
    result = await listBreaches(
      { ...(status ? { status } : {}), page, pageSize: PAGE_SIZE },
      actor,
    );
  } catch (e) {
    if (!isDomainError(e)) throw e;
    error = e.code;
  }
  const pages = result ? Math.max(1, Math.ceil(result.total / PAGE_SIZE)) : 1;
  const pageHref = (n: number) =>
    `/privacy/breaches?${new URLSearchParams({ ...(status ? { status } : {}), page: String(n) })}`;

  return (
    <Container asChild size="lg">
      <main className="py-10 [overflow-wrap:anywhere]">
        <Stack gap={6}>
          <PageHeader
            title="Data breaches"
            description={
              <>
                Every incident where personal data was seen, changed or lost by mistake or attack
                (GDPR art. 33). Log it as soon as you know: if it is a risk to people, the{" "}
                {GBA_NAME} must be told within 72 hours.
              </>
            }
            action={
              result && canManage ? (
                <Button asChild>
                  <a href="/privacy/breaches/new">Log a breach</a>
                </Button>
              ) : null
            }
          />

          {error ? (
            <Alert variant="error" title="You can't see the breach register">
              {breachErrorMessage(error)}
            </Alert>
          ) : null}

          {result && result.overdueTotal > 0 ? (
            <Alert variant="error" title="Notice to the authority overdue">
              {result.overdueTotal} breach{result.overdueTotal === 1 ? " is" : "es are"} past the 72
              hours without a recorded notice to the authority. Record the notice, or assess the
              risk as unlikely if it is.
            </Alert>
          ) : null}

          {result ? (
            <>
              <search>
                <form
                  method="get"
                  action="/privacy/breaches"
                  className="flex flex-wrap items-end gap-3"
                >
                  <div className="flex min-w-48 flex-col gap-1.5">
                    <Label htmlFor="breach-status">Status</Label>
                    <Select id="breach-status" name="status" defaultValue={status ?? ""}>
                      <option value="">All statuses</option>
                      {BREACH_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {BREACH_STATUS_LABELS[s]}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <Button type="submit" variant="secondary">
                    Filter
                  </Button>
                </form>
              </search>

              {result.items.length === 0 ? (
                <EmptyState
                  title={status ? "No breaches match this filter" : "No breaches logged"}
                  data-testid="breaches-empty"
                />
              ) : (
                <ResponsiveTable>
                  <caption className="sr-only">
                    Data breaches, page {result.page} of {pages}
                  </caption>
                  <TableHead>
                    <TableRow className="border-b border-[var(--color-border-strong)]">
                      <TableHeader scope="col" className="py-2 pr-4 font-semibold">
                        Breach
                      </TableHeader>
                      <TableHeader scope="col" className="py-2 pr-4 font-semibold">
                        Aware since
                      </TableHeader>
                      <TableHeader scope="col" className="py-2 pr-4 font-semibold">
                        Risk
                      </TableHeader>
                      <TableHeader scope="col" className="py-2 pr-4 font-semibold">
                        Authority
                      </TableHeader>
                      <TableHeader scope="col" className="py-2 font-semibold">
                        Status
                      </TableHeader>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {result.items.map((item) => (
                      <TableRow key={item.id} className="border-b border-[var(--color-border)]">
                        <TableCell label="Breach" className="py-2 pr-4">
                          <Link href={`/privacy/breaches/${item.id}`}>{item.title}</Link>
                        </TableCell>
                        <TableCell label="Aware since" className="py-2 pr-4">
                          {formatMoment(item.awareAt)}
                        </TableCell>
                        <TableCell label="Risk" className="py-2 pr-4">
                          <Badge variant={BREACH_RISK_BADGE[item.risk]}>
                            {BREACH_RISK_SHORT[item.risk]}
                          </Badge>
                        </TableCell>
                        <TableCell label="Authority" className="py-2 pr-4 tabular-nums">
                          {item.authorityNotifiedAt ? (
                            `Told ${formatMoment(item.authorityNotifiedAt)}`
                          ) : item.authorityOverdue ? (
                            <Badge variant="error">Overdue</Badge>
                          ) : item.hoursLeft !== null ? (
                            hoursLabel(item.hoursLeft)
                          ) : (
                            <span className="text-[var(--color-text-subtle)]">Not needed</span>
                          )}
                        </TableCell>
                        <TableCell label="Status" className="py-2">
                          <Badge variant={BREACH_STATUS_BADGE[item.status]}>
                            {BREACH_STATUS_LABELS[item.status]}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </ResponsiveTable>
              )}

              <nav aria-label="Pages" className="flex items-center gap-4">
                {result.page > 1 ? (
                  <Link href={pageHref(result.page - 1)}>Previous page</Link>
                ) : null}
                <span className="text-sm text-[var(--color-text-subtle)]">
                  Page {result.page} of {pages} · {result.total} breach
                  {result.total === 1 ? "" : "es"}
                </span>
                {result.page < pages ? (
                  <Link href={pageHref(result.page + 1)}>Next page</Link>
                ) : null}
              </nav>
            </>
          ) : null}
        </Stack>
      </main>
    </Container>
  );
}
