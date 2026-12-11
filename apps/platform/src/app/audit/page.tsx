import { isDomainError } from "@igs/kernel";
import {
  type AuditEntryView,
  type AuditPage,
  DENIED_ACTION,
  listAuditEvents,
} from "@igs/module-audit";
import { type StaffMember, listStaff } from "@igs/module-identity";
import {
  Alert,
  Badge,
  Button,
  Container,
  EmptyState,
  Input,
  Label,
  Link,
  Select,
  Stack,
  cn,
} from "@igs/ui";

import {
  AUDIT_LENSES,
  AUDIT_RANGES,
  type AuditFilters,
  actionDomain,
  actionLabel,
  actionTone,
  actorLabel,
  addDays,
  auditHref,
  auditHrefWith,
  brusselsDay,
  brusselsDayStart,
  brusselsTime,
  dataKeyLabel,
  dataValue,
  dayHeading,
  entityHref,
  entityLabel,
  filtersOf,
  groupByDay,
  isId,
  shortId,
} from "../../components/audit-labels";
import { identityErrorMessage } from "../../components/identity-labels";
import { PageHeader } from "../../components/page-header";
import { requestOrigin, requireStaffActor } from "../../server/actor";
import { ensureKernelConfigured } from "../../server/kernel";

export const metadata = { title: "Audit trail · IGS-Pharma Platform" };

const PAGE_SIZE = 50;

interface Props {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const pill =
  "inline-flex items-center rounded-full border px-3 py-1 text-sm no-underline transition-colors";
const pillIdle =
  "border-[var(--color-border)] text-[var(--color-text)] hover:border-[var(--color-border-strong)] hover:bg-[var(--color-surface-2)]";
const pillActive =
  "border-[var(--color-primary)] bg-[var(--color-primary-muted)] font-semibold text-[var(--color-primary-active)]";

/**
 * The audit trail (igs-pharma#220): who did what and when, newest first, read-only. One-click views
 * (a part of the business, refused actions, a period), and every entry opens to show its details
 * with links to follow: everything this person did, everything about this record, the record itself.
 * Filters by action (exact, or a prefix ending in "."), by staff member, by entity id and by Brussels
 * days; "Refused actions only" shows `kernel.access.denied`. The owner only.
 */
export default async function AuditPageView({ searchParams }: Props) {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const now = new Date();
  const today = brusselsDay(now);
  const filters = filtersOf(await searchParams, now);
  const from = brusselsDayStart(filters.fromDay) as Date;
  const to = brusselsDayStart(addDays(filters.toDay, 1)) as Date;

  let result: AuditPage | null = null;
  let error: string | null = null;
  let staff: readonly StaffMember[] = [];
  try {
    result = await listAuditEvents(
      {
        from,
        to,
        ...(filters.refused
          ? { action: DENIED_ACTION }
          : filters.action
            ? { action: filters.action }
            : {}),
        ...(filters.actorId ? { actorId: filters.actorId } : {}),
        ...(filters.entityId ? { entityId: filters.entityId } : {}),
        page: filters.page,
        pageSize: PAGE_SIZE,
      },
      actor,
      // a refused visit is itself audited (igs-pharma#210), with the hashed origin
      { origin: await requestOrigin() },
    );
    staff = await listStaff({}, actor);
  } catch (e) {
    if (!isDomainError(e)) throw e;
    error = e.code;
  }
  const names = new Map(staff.map((member) => [member.id, member.name]));
  const days = result ? groupByDay(result.items) : [];

  return (
    <Container asChild size="lg">
      <main className="py-10">
        <Stack gap={6}>
          <PageHeader
            title="Audit trail"
            description="Who did what and when, newest first. Open an entry to see its details and follow it: to the record, to everything about it, or to everything that person did."
          />

          {error ? (
            <Alert variant="error" title="You can't see the audit trail">
              {error === "kernel.validation_failed"
                ? "Those filters are not valid. Pick at most a year, and an action like identity.field_intake.registered or a prefix ending in a dot."
                : identityErrorMessage(error)}
            </Alert>
          ) : (
            <p className="max-w-prose rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-4 py-3 text-sm text-[var(--color-text-subtle)]">
              Written by the system, never by hand: entries cannot be changed or removed, each is
              chained to the one before it by a hash, and the chain is checked every day. Personal
              details are never stored here, only ids, codes and hashes.
            </p>
          )}

          {error ? null : (
            <>
              <Views filters={filters} today={today} />
              <Search filters={filters} staff={staff} />
              <ActiveFilters filters={filters} names={names} />
            </>
          )}

          {result ? (
            result.items.length === 0 ? (
              <EmptyState
                title="Nothing in the trail matches these filters"
                data-testid="audit-empty"
              >
                <p>Try a longer period, or remove a filter.</p>
              </EmptyState>
            ) : (
              <>
                <section aria-label="Audit entries" data-testid="audit-trail">
                  <p className="mb-4 text-sm text-[var(--color-text-subtle)]">
                    {result.page > 1 ? `Page ${result.page}: ` : ""}
                    {result.items.length} {result.items.length === 1 ? "entry" : "entries"} from{" "}
                    {filters.fromDay} to {filters.toDay}
                    {result.hasMore ? ", older ones on the next page" : ""}.
                  </p>
                  <Stack gap={6}>
                    {days.map((group) => (
                      <section key={group.day} aria-labelledby={`day-${group.day}`}>
                        <h2
                          id={`day-${group.day}`}
                          className="sticky top-0 z-10 mb-2 flex items-baseline gap-3 bg-[var(--color-page)] py-2 font-display text-lg text-[var(--color-primary)]"
                        >
                          {dayHeading(group.day, today)}
                          <span className="font-sans text-sm text-[var(--color-text-subtle)]">
                            {group.items.length}
                          </span>
                        </h2>
                        <ol className="flex flex-col gap-2">
                          {group.items.map((item) => (
                            <Entry key={item.seq} item={item} filters={filters} names={names} />
                          ))}
                        </ol>
                      </section>
                    ))}
                  </Stack>
                </section>
                <nav aria-label="Pages" className="flex gap-4">
                  {result.page > 1 ? (
                    <Link href={auditHref(filters, result.page - 1)}>Newer</Link>
                  ) : null}
                  {result.hasMore ? (
                    <Link href={auditHref(filters, result.page + 1)}>Older</Link>
                  ) : null}
                </nav>
              </>
            )
          ) : null}
        </Stack>
      </main>
    </Container>
  );
}

/** The one-click views: a part of the business (or refused actions) and a period ending today. */
function Views({ filters, today }: { readonly filters: AuditFilters; readonly today: string }) {
  const lensActive = (action?: string) =>
    !filters.refused && (filters.action ?? undefined) === action;
  return (
    <div className="flex flex-col gap-3">
      <nav aria-label="What to show" className="flex flex-wrap gap-2">
        {AUDIT_LENSES.map((lens) => (
          <a
            key={lens.label}
            href={auditHrefWith(filters, { action: lens.action ?? null, refused: false })}
            aria-current={lensActive(lens.action) ? "page" : undefined}
            className={cn(pill, lensActive(lens.action) ? pillActive : pillIdle)}
          >
            {lens.label}
          </a>
        ))}
        <a
          href={auditHrefWith(filters, { action: null, refused: true })}
          aria-current={filters.refused ? "page" : undefined}
          className={cn(
            pill,
            filters.refused
              ? "border-[var(--color-error)] bg-[var(--color-error-subtle)] font-semibold text-[var(--color-error-text)]"
              : pillIdle,
          )}
        >
          Refused
        </a>
      </nav>
      <nav aria-label="Period" className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-[var(--color-text-subtle)]">Period:</span>
        {AUDIT_RANGES.map((range) => {
          const fromDay = addDays(today, -(range.days - 1));
          const active = filters.toDay === today && filters.fromDay === fromDay;
          return (
            <a
              key={range.label}
              href={auditHrefWith(filters, { fromDay, toDay: today })}
              aria-current={active ? "page" : undefined}
              className={cn(pill, "px-2.5 py-0.5", active ? pillActive : pillIdle)}
            >
              {range.label}
            </a>
          );
        })}
      </nav>
    </div>
  );
}

/** The full search: exact dates, an action or prefix, a person, an id. */
function Search({
  filters,
  staff,
}: {
  readonly filters: AuditFilters;
  readonly staff: readonly StaffMember[];
}) {
  return (
    <search>
      <form
        method="get"
        action="/audit"
        className="flex flex-wrap items-end gap-3 rounded-md border border-[var(--color-border)] p-4"
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="audit-from">From</Label>
          <Input id="audit-from" name="from" type="date" defaultValue={filters.fromDay} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="audit-to">To</Label>
          <Input id="audit-to" name="to" type="date" defaultValue={filters.toDay} />
        </div>
        <div className="flex min-w-56 flex-col gap-1.5">
          <Label htmlFor="audit-action">Action</Label>
          <Input
            id="audit-action"
            name="action"
            defaultValue={filters.refused ? "" : (filters.action ?? "")}
            placeholder="e.g. orders.order. or a full action"
            autoComplete="off"
          />
        </div>
        <div className="flex min-w-48 flex-col gap-1.5">
          <Label htmlFor="audit-actor">Who</Label>
          <Select id="audit-actor" name="actor" defaultValue={filters.actorId ?? ""}>
            <option value="">Anyone</option>
            {staff.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex min-w-48 flex-col gap-1.5">
          <Label htmlFor="audit-entity">Record id</Label>
          <Input
            id="audit-entity"
            name="entity"
            defaultValue={filters.entityId ?? ""}
            placeholder="an order, product, account…"
            autoComplete="off"
          />
        </div>
        <label className="flex items-center gap-2 pb-2">
          <input
            type="checkbox"
            name="refused"
            value="1"
            defaultChecked={filters.refused}
            data-testid="audit-refused"
          />
          <span>Refused actions only</span>
        </label>
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>
    </search>
  );
}

/** What narrows the trail now, each removable with one click. */
function ActiveFilters({
  filters,
  names,
}: {
  readonly filters: AuditFilters;
  readonly names: ReadonlyMap<string, string>;
}) {
  const chips: { label: string; href: string }[] = [];
  if (filters.actorId) {
    chips.push({
      label: `Who: ${actorLabel("user", filters.actorId, names)}`,
      href: auditHrefWith(filters, { actorId: null }),
    });
  }
  if (filters.entityId) {
    chips.push({
      label: `Record: ${shortId(filters.entityId)}`,
      href: auditHrefWith(filters, { entityId: null }),
    });
  }
  if (filters.action && !filters.refused) {
    chips.push({
      label: `Action: ${filters.action.endsWith(".") ? `${filters.action}…` : actionLabel(filters.action)}`,
      href: auditHrefWith(filters, { action: null }),
    });
  }
  if (chips.length === 0) return null;
  return (
    <ul aria-label="Active filters" className="flex flex-wrap items-center gap-2 text-sm">
      {chips.map((chip) => (
        <li key={chip.label}>
          <a
            href={chip.href}
            className="inline-flex items-center gap-2 rounded-full bg-[var(--color-surface-2)] px-3 py-1 text-[var(--color-text)] no-underline hover:bg-[var(--color-border)]"
          >
            {chip.label}
            <span aria-hidden="true">×</span>
            <span className="sr-only">(remove this filter)</span>
          </a>
        </li>
      ))}
      <li>
        <Link href="/audit" className="text-sm">
          Clear all
        </Link>
      </li>
    </ul>
  );
}

const TONE_BORDER = {
  refused: "border-l-[var(--color-error)]",
  sensitive: "border-l-[var(--color-accent-strong)]",
  routine: "border-l-[var(--color-border)]",
} as const;

/** One entry: a line to scan, and, opened, everything it records and where to go from it. */
function Entry({
  item,
  filters,
  names,
}: {
  readonly item: AuditEntryView;
  readonly filters: AuditFilters;
  readonly names: ReadonlyMap<string, string>;
}) {
  const tone = actionTone(item.action);
  const refused = item.action === DENIED_ACTION;
  const who = actorLabel(item.actorType, item.actorId, names);
  const operation =
    refused && typeof item.data["operation"] === "string" ? item.data["operation"] : null;
  const recordHref = entityHref(item.entityType, item.entityId);
  const about =
    item.entityType && item.entityId
      ? `${entityLabel(item.entityType)} ${shortId(item.entityId)}`
      : null;

  return (
    <li data-testid="audit-entry">
      <details
        className={cn(
          "group rounded-md border border-l-4 border-[var(--color-border)] bg-[var(--color-surface)]",
          TONE_BORDER[tone],
        )}
      >
        <summary className="flex cursor-pointer list-none items-start gap-4 px-4 py-3 [&::-webkit-details-marker]:hidden">
          <time
            dateTime={item.at.toISOString()}
            className="w-20 shrink-0 pt-0.5 font-mono text-sm text-[var(--color-text-subtle)]"
          >
            {brusselsTime(item.at)}
          </time>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">{actionLabel(item.action)}</span>
              {refused ? <Badge variant="error">Refused</Badge> : null}
              {operation ? <span className="font-mono text-sm break-all">{operation}</span> : null}
              {tone === "sensitive" ? <Badge variant="amber">Check</Badge> : null}
            </span>
            <span className="text-sm text-[var(--color-text-subtle)]">
              {who}
              {about ? ` · ${about}` : ""}
              {" · "}
              {actionDomain(item.action)}
            </span>
          </span>
          <span
            aria-hidden="true"
            className="pt-0.5 text-[var(--color-text-subtle)] transition-transform group-open:rotate-90"
          >
            ›
          </span>
        </summary>

        <div className="border-t border-[var(--color-border)] px-4 py-3 text-sm">
          <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-[10rem_1fr]">
            <dt className="text-[var(--color-text-subtle)]">Action</dt>
            <dd className="flex flex-wrap items-center gap-x-3">
              <span className="font-mono break-all">{item.action}</span>
              <a href={auditHrefWith(filters, { action: item.action })}>Only this action</a>
            </dd>

            <dt className="text-[var(--color-text-subtle)]">Who</dt>
            <dd className="flex flex-wrap items-center gap-x-3">
              <span>
                {who}
                <span className="ml-2 font-mono text-xs text-[var(--color-text-subtle)]">
                  {item.actorType}:{item.actorId}
                </span>
              </span>
              {filters.actorId === item.actorId ? null : (
                <a href={auditHrefWith(filters, { actorId: item.actorId })}>
                  Everything {item.actorType === "user" ? "they did" : "it did"}
                </a>
              )}
            </dd>

            {item.entityType && item.entityId ? (
              <>
                <dt className="text-[var(--color-text-subtle)]">About</dt>
                <dd className="flex flex-wrap items-center gap-x-3">
                  <span>
                    {entityLabel(item.entityType)}{" "}
                    <span className="font-mono break-all">{item.entityId}</span>
                  </span>
                  {recordHref ? <a href={recordHref}>Open</a> : null}
                  {filters.entityId === item.entityId ? null : (
                    <a href={auditHrefWith(filters, { entityId: item.entityId })}>
                      Its whole history
                    </a>
                  )}
                </dd>
              </>
            ) : null}

            {Object.entries(item.data).map(([key, value]) => (
              <div key={key} className="contents">
                <dt className="text-[var(--color-text-subtle)]">{dataKeyLabel(key)}</dt>
                <dd className="flex flex-wrap items-center gap-x-3">
                  <span className="font-mono break-all">{dataValue(value)}</span>
                  {isId(value) && value !== item.entityId && value !== filters.entityId ? (
                    <a href={auditHrefWith(filters, { entityId: value })}>Its history</a>
                  ) : null}
                </dd>
              </div>
            ))}

            <dt className="text-[var(--color-text-subtle)]">Entry</dt>
            <dd className="text-[var(--color-text-subtle)]">
              #{item.seq} in the chain
              {item.hasOrigin ? " · address and browser recorded as hashes only" : ""}
            </dd>
          </dl>
        </div>
      </details>
    </li>
  );
}
