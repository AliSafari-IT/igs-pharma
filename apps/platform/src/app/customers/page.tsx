import { customerAppAuthLastSignIns } from "@igs/auth";
import { isDomainError } from "@igs/kernel";
import { type CustomerPage, listCustomers } from "@igs/module-identity";
import { countOrdersByCustomer, findOrderCustomer } from "@igs/module-orders";
import { PERMISSIONS, hasPermission } from "@igs/rbac";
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
} from "@igs/ui";

import {
  CUSTOMER_PAGE_SIZE,
  CUSTOMER_STATUS_BADGE,
  CUSTOMER_STATUS_LABELS,
  CUSTOMER_STATUS_VALUES,
  customerListHref,
  customerListParams,
  customerName,
  looksLikeOrderReference,
} from "../../components/customer-labels";
import { identityErrorMessage } from "../../components/identity-labels";
import { PageHeader } from "../../components/page-header";
import { formatDay, formatMoment } from "../../components/privacy-labels";
import {
  ResponsiveTable,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../components/responsive-table";
import { countLine, pageCount } from "../../lib/list-query";
import { requestOrigin, requireStaffActor } from "../../server/actor";
import { ensureKernelConfigured } from "../../server/kernel";

export const metadata = { title: "Customers · IGS-Pharma Platform" };

/** The newer of two moments, either of which may be unknown. */
const newer = (a: Date | null, b: Date | undefined) => (b && (!a || b > a) ? b : a);

/**
 * The webshop's customers (igs-pharma#279): name, address, status, when they registered and last
 * signed in, and how many orders they placed. Search by name, address or order number; filter by
 * status; paginated in the database. Personal data: the owner and the pharmacists only
 * (`customers.read`); staff accounts and erased customers are never listed.
 */
export default async function CustomersPage({
  searchParams,
}: {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const params = customerListParams(await searchParams);
  const { q, status, page } = params;
  const origin = await requestOrigin();
  let result: CustomerPage | null = null;
  let orders: ReadonlyMap<string, number> = new Map();
  let signIns: ReadonlyMap<string, Date> = new Map();
  let error: string | null = null;
  try {
    // an order number: the customer who placed it is listed too (identity can't read orders)
    const buyer =
      q && looksLikeOrderReference(q) ? await findOrderCustomer({ reference: q }, actor) : null;
    result = await listCustomers(
      {
        ...(q ? { q } : {}),
        ...(buyer ? { alsoIds: [buyer] } : {}),
        ...(status ? { status } : {}),
        page,
        pageSize: CUSTOMER_PAGE_SIZE,
      },
      actor,
      { origin },
    );
    const ids = result.items.map((item) => item.id);
    [orders, signIns] = await Promise.all([
      countOrdersByCustomer({ customerIds: ids }, actor),
      customerAppAuthLastSignIns(ids),
    ]);
  } catch (e) {
    if (!isDomainError(e)) throw e;
    error = e.code;
  }
  const pages = result ? pageCount(result.total, CUSTOMER_PAGE_SIZE) : 1;

  return (
    <Container asChild size="lg">
      <main className="py-10 [overflow-wrap:anywhere]">
        <Stack gap={6}>
          <PageHeader
            title="Customers"
            description={
              <>
                Everyone with a webshop account. This is personal data: open a customer only when
                you need to, every visit is recorded. To invite someone at the counter or on the
                phone, use <Link href="/customer-invitations">Customer invitations</Link>.
              </>
            }
          />
          {error || !result ? (
            <Alert variant="error" title="You can't see the customers">
              {identityErrorMessage(error ?? undefined)}
            </Alert>
          ) : (
            <>
              <search>
                <form method="get" action="/customers" className="flex flex-wrap items-end gap-3">
                  <div className="flex min-w-64 flex-1 flex-col gap-1.5">
                    <Label htmlFor="customer-q">Name, e-mail address or order number</Label>
                    <Input
                      id="customer-q"
                      name="q"
                      type="search"
                      defaultValue={q}
                      maxLength={100}
                    />
                  </div>
                  <div className="flex min-w-40 flex-col gap-1.5">
                    <Label htmlFor="customer-status">Status</Label>
                    <Select id="customer-status" name="status" defaultValue={status ?? ""}>
                      <option value="">All statuses</option>
                      {CUSTOMER_STATUS_VALUES.map((value) => (
                        <option key={value} value={value}>
                          {CUSTOMER_STATUS_LABELS[value]}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <Button type="submit" variant="secondary">
                    Search
                  </Button>
                  {q || status ? (
                    <Link
                      href="/customers"
                      className="inline-flex min-h-[44px] items-center"
                      data-testid="clear-search"
                    >
                      Clear search
                    </Link>
                  ) : null}
                </form>
              </search>

              {result.items.length === 0 ? (
                <EmptyState
                  title={q || status ? "No customers match this search" : "No customers yet"}
                  data-testid="customers-empty"
                />
              ) : (
                <ResponsiveTable>
                  <caption className="sr-only">
                    Customers, page {result.page} of {pages}
                  </caption>
                  <TableHead>
                    <TableRow className="border-b border-[var(--color-border-strong)]">
                      {["Name", "Status", "Registered", "Last sign-in", "Orders"].map((label) => (
                        <TableHeader
                          key={label}
                          scope="col"
                          className="py-2 pr-4 font-semibold last:pr-0"
                        >
                          {label}
                        </TableHeader>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {result.items.map((item) => {
                      const lastSignIn = newer(item.lastSignInAt, signIns.get(item.id));
                      return (
                        <TableRow
                          key={item.id}
                          className="border-b border-[var(--color-border)] align-top"
                          data-testid="customer-row"
                        >
                          <TableCell label="Name" className="py-3 pr-4">
                            <Link href={`/customers/${item.id}`} className="font-medium">
                              {customerName(item.name)}
                            </Link>
                            <div className="text-[var(--color-text-subtle)]">{item.email}</div>
                          </TableCell>
                          <TableCell label="Status" className="py-3 pr-4">
                            <Badge variant={CUSTOMER_STATUS_BADGE[item.status]}>
                              {CUSTOMER_STATUS_LABELS[item.status]}
                            </Badge>
                          </TableCell>
                          <TableCell label="Registered" className="py-3 pr-4">
                            {formatDay(item.registeredAt)}
                          </TableCell>
                          <TableCell label="Last sign-in" className="py-3 pr-4">
                            {lastSignIn ? (
                              formatMoment(lastSignIn)
                            ) : (
                              <span className="text-[var(--color-text-subtle)]">
                                none on record
                              </span>
                            )}
                          </TableCell>
                          <TableCell label="Orders" className="py-3 tabular-nums">
                            {orders.get(item.id) ?? 0}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </ResponsiveTable>
              )}

              <nav aria-label="Pages" className="flex items-center gap-4">
                {page > 1 ? (
                  <Link href={customerListHref(params, page - 1)}>Previous page</Link>
                ) : null}
                <span className="text-sm text-[var(--color-text-subtle)]">
                  {countLine(result.page, pages, result.total, "customer")}
                </span>
                {page < pages ? (
                  <Link href={customerListHref(params, page + 1)}>Next page</Link>
                ) : null}
              </nav>
              {hasPermission(actor.roles, PERMISSIONS.customers.manage) ? null : (
                <p className="text-sm text-[var(--color-text-subtle)]">
                  Only the owner can suspend or reactivate a customer, or send them the sign-in mail
                  again.
                </p>
              )}
            </>
          )}
        </Stack>
      </main>
    </Container>
  );
}
