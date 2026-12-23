import type { ResolvedActor } from "@igs/auth";
import { getFeatureFlags } from "@igs/config/feature-flags";
import { isDomainError } from "@igs/kernel";
import {
  DOCUMENT_TYPES,
  type DocumentPage,
  type DocumentType,
  listDocuments,
} from "@igs/module-invoicing";
import { Alert, Container, EmptyState, Link, Stack } from "@igs/ui";
import { Suspense } from "react";

import {
  DOCUMENT_TYPE_LABELS,
  formatDay,
  invoiceErrorMessage,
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
import { TableSkeleton } from "../../components/table-skeleton";
import { parseListQuery } from "../../lib/list-query";
import { requireStaffActor } from "../../server/actor";
import { ensureKernelConfigured } from "../../server/kernel";

export const metadata = { title: "Invoices · IGS-Pharma Platform" };

const PAGE_SIZE = 25;

/** One list per type (each has its own number series); a new search looks in all of them. */
const LISTS: readonly { readonly path: string; readonly type?: DocumentType }[] = [
  { path: "/invoices" },
  ...DOCUMENT_TYPES.map((type) => ({ path: `/invoices?type=${type}`, type })),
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
  const type = DOCUMENT_TYPES.find((value) => value === params.type);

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
                  <li key={list.path}>
                    <Link
                      href={list.path}
                      aria-current={current ? "page" : undefined}
                      className={current ? "font-semibold" : undefined}
                    >
                      {list.type ? `${DOCUMENT_TYPE_LABELS[list.type]}s` : "All"}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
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
  type: DocumentType | undefined;
  q: string;
  page: number;
}) {
  let result: DocumentPage;
  try {
    result = await listDocuments(
      { ...(type ? { type } : {}), ...(q ? { search: q } : {}), page, pageSize: PAGE_SIZE },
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
        title={q || type ? "Nothing found" : "No invoices yet"}
        data-testid="invoices-empty"
      />
    );
  }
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
                {DOCUMENT_TYPE_LABELS[item.type]}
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
              <TableCell label="Total" className="py-2 text-right tabular-nums">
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
