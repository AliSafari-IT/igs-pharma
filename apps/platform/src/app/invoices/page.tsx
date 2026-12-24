import type { ResolvedActor } from "@igs/auth";
import { getFeatureFlags } from "@igs/config/feature-flags";
import { isDomainError } from "@igs/kernel";
import {
  DOCUMENT_TYPES,
  type DocumentListItem,
  type DocumentPage,
  RETRYABLE_STATUSES,
  listDocuments,
} from "@igs/module-invoicing";
import { PERMISSIONS, hasPermission } from "@igs/rbac";
import { Alert, Badge, Container, EmptyState, Link, Stack } from "@igs/ui";
import { Suspense } from "react";

import {
  DOCUMENT_TYPE_LABELS,
  TRANSMISSION_BADGE,
  TRANSMISSION_LABELS,
  formatDay,
  invoiceErrorMessage,
  transmissionNote,
} from "../../components/invoice-labels";
import { ListPager } from "../../components/list-pager";
import { ListSearch } from "../../components/list-search";
import { PageHeader } from "../../components/page-header";
import { formatEuros } from "../../components/price-labels";
import {
  ResponsiveTable,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../components/responsive-table";
import { SendAgain } from "../../components/send-again";
import { TableSkeleton } from "../../components/table-skeleton";
import { parseListQuery } from "../../lib/list-query";
import { requireStaffActor } from "../../server/actor";
import { ensureKernelConfigured } from "../../server/kernel";

export const metadata = { title: "Invoices · IGS-Pharma Platform" };

const PAGE_SIZE = 25;

/** What Peppol did not deliver (#311), as a list of its own. */
const ATTENTION = "attention";

/** One list per type (each has its own number series); a new search looks in all of them. */
const LISTS: readonly { readonly label: string; readonly type?: string }[] = [
  { label: "All" },
  ...DOCUMENT_TYPES.map((type) => ({ label: `${DOCUMENT_TYPE_LABELS[type]}s`, type })),
  { label: "Needs attention", type: ATTENTION },
];

interface Props {
  readonly searchParams: Promise<{
    type?: string | string[];
    q?: string | string[];
    page?: string | string[];
  }>;
}

/** Finance → Invoices (igs-pharma#309): every invoice and credit note, newest first. */
export default async function InvoicesPage({ searchParams }: Props) {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const params = await searchParams;
  const { q, page } = parseListQuery(params);
  const type = LISTS.find((list) => list.type === params.type)?.type;

  return (
    <Container asChild size="lg">
      <main className="py-10">
        <Stack gap={6}>
          <PageHeader
            title="Invoices"
            description="An invoice is made when a customer asks for one. A refund makes its credit note. Neither can be changed or deleted."
          />
          {getFeatureFlags().invoices ? null : (
            <Alert variant="info" title="Invoices are switched off" data-testid="invoices-off">
              Nobody can ask for a new invoice until the accountant has confirmed how the shop
              issues them. Documents that already exist stay here.
            </Alert>
          )}
          <ListSearch
            action="/invoices"
            id="invoice-search"
            label="Search by number, order or customer"
            q={q}
          />
          <nav aria-label="Document types">
            <ul className="flex flex-wrap gap-2">
              {LISTS.map((list) => {
                const current = list.type === type;
                return (
                  <li key={list.label}>
                    <Link
                      href={list.type ? `/invoices?type=${list.type}` : "/invoices"}
                      aria-current={current ? "page" : undefined}
                      className={current ? "font-semibold" : undefined}
                    >
                      {list.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          {type === ATTENTION ? (
            <p>
              Invoices and credit notes for companies that Peppol did not deliver: refused, the
              company is not on Peppol, or still on their way after a day.
            </p>
          ) : null}
          <Suspense key={`${type ?? ""}|${q}|${page}`} fallback={<TableSkeleton columns={6} />}>
            <DocumentsTable actor={actor} type={type} q={q} page={page} />
          </Suspense>
        </Stack>
      </main>
    </Container>
  );
}

async function DocumentsTable({
  actor,
  type,
  q,
  page,
}: {
  actor: ResolvedActor;
  type: string | undefined;
  q: string;
  page: number;
}) {
  const canSend = hasPermission(actor.roles, PERMISSIONS.invoicing.issue);
  const documentType = DOCUMENT_TYPES.find((value) => value === type);
  let result: DocumentPage;
  try {
    result = await listDocuments(
      {
        ...(documentType ? { type: documentType } : {}),
        attention: type === ATTENTION,
        ...(q ? { search: q } : {}),
        page,
        pageSize: PAGE_SIZE,
      },
      actor,
    );
  } catch (error) {
    if (!isDomainError(error)) throw error;
    return (
      <Alert variant="error" title="You can't see the invoices">
        {invoiceErrorMessage(error.code)}
      </Alert>
    );
  }
  if (result.items.length === 0) {
    return (
      <EmptyState
        title={
          type === ATTENTION && !q
            ? "Nothing needs attention"
            : q || type
              ? "Nothing found"
              : "No invoices yet"
        }
        data-testid="invoices-empty"
      />
    );
  }
  // the column takes room, so only when a company's document is on this page
  const peppol = result.items.some((item) => item.transmission);
  return (
    <>
      <ResponsiveTable>
        <caption className="sr-only">Invoices and credit notes</caption>
        <TableHead>
          <TableRow className="border-b border-[var(--color-border-strong)]">
            <TableHeader scope="col" className="py-2 pr-4 font-semibold">
              Number
            </TableHeader>
            <TableHeader scope="col" className="py-2 pr-4 font-semibold">
              Type
            </TableHeader>
            <TableHeader scope="col" className="py-2 pr-4 font-semibold">
              Date
            </TableHeader>
            <TableHeader scope="col" className="py-2 pr-4 font-semibold">
              Customer
            </TableHeader>
            <TableHeader scope="col" className="py-2 pr-4 font-semibold">
              Order
            </TableHeader>
            {peppol ? (
              <TableHeader scope="col" className="py-2 pr-4 font-semibold">
                Peppol
              </TableHeader>
            ) : null}
            <TableHeader scope="col" className="py-2 text-right font-semibold tabular-nums">
              Total
            </TableHeader>
          </TableRow>
        </TableHead>
        <TableBody>
          {result.items.map((item) => (
            <TableRow key={item.documentId} className="border-b border-[var(--color-border)]">
              <TableCell label="Number" className="py-2 pr-4">
                {/* a plain link: the PDF is not a page to prefetch */}
                <a
                  href={`/invoices/${item.documentId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="underline underline-offset-2"
                >
                  <code>{item.reference}</code> (PDF)
                </a>
              </TableCell>
              <TableCell label="Type" className="py-2 pr-4">
                <span className="whitespace-nowrap">{DOCUMENT_TYPE_LABELS[item.type]}</span>
                {item.invoiceReference ? (
                  <span className="text-[var(--color-text-subtle)]">
                    {" "}
                    for <code>{item.invoiceReference}</code>
                  </span>
                ) : null}
              </TableCell>
              <TableCell label="Date" className="py-2 pr-4">
                {formatDay(item.issuedOn)}
              </TableCell>
              <TableCell label="Customer" className="py-2 pr-4">
                {item.buyerName}
              </TableCell>
              <TableCell label="Order" className="py-2 pr-4">
                <Link href={`/orders/${item.orderId}`}>
                  <code>{item.orderReference}</code>
                </Link>
              </TableCell>
              {peppol ? (
                <TableCell label="Peppol" className="py-2 pr-4">
                  <PeppolStatus item={item} canSend={canSend} />
                </TableCell>
              ) : null}
              <TableCell label="Total" className="whitespace-nowrap py-2 text-right tabular-nums">
                {item.type === "credit_note" ? "−" : ""}
                {formatEuros(item.totalCents)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </ResponsiveTable>
      <ListPager
        path="/invoices"
        {...(type ? { params: { type } } : {})}
        q={q}
        page={result.page}
        pageSize={PAGE_SIZE}
        total={result.total}
        noun="document"
      />
    </>
  );
}

/** How far a company's document got, its e-invoice, and "Send again" once it stopped (#311). */
function PeppolStatus({
  item,
  canSend,
}: { readonly item: DocumentListItem; readonly canSend: boolean }) {
  const { transmission } = item;
  if (!transmission) return <span className="text-[var(--color-text-subtle)]">Not needed</span>;
  const note = transmissionNote(transmission);
  const stopped = RETRYABLE_STATUSES.some((status) => status === transmission.status);
  return (
    <div className="flex max-w-64 flex-col items-start gap-1" data-testid="peppol-status">
      <Badge variant={TRANSMISSION_BADGE[transmission.status]}>
        {TRANSMISSION_LABELS[transmission.status]}
      </Badge>
      {note ? <span className="text-sm text-[var(--color-text-subtle)]">{note}</span> : null}
      <a href={`/invoices/${item.documentId}/xml`} className="text-sm underline underline-offset-2">
        E-invoice <span className="sr-only">{item.reference}</span> (XML)
      </a>
      {stopped && canSend ? (
        <SendAgain documentId={item.documentId} reference={item.reference} />
      ) : null}
    </div>
  );
}
