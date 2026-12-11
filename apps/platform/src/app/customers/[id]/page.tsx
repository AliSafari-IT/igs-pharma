import { customerAppAuthLastSignIns } from "@igs/auth";
import { isDomainError } from "@igs/kernel";
import { type CustomerDetail, viewCustomer } from "@igs/module-identity";
import { type CustomerOrderItem, listCustomerOrders } from "@igs/module-orders";
import {
  type DsrListItem,
  type SubjectConsents,
  getConsents,
  isFinalDsrStatus,
  listDsr,
} from "@igs/module-privacy";
import { PERMISSIONS, hasPermission } from "@igs/rbac";
import { Alert, Badge, Container, EmptyState, Link, Stack } from "@igs/ui";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { CustomerActions } from "../../../components/customer-actions";
import {
  CUSTOMER_LOCALE_LABELS,
  CUSTOMER_STATUS_BADGE,
  CUSTOMER_STATUS_LABELS,
  customerName,
} from "../../../components/customer-labels";
import { identityErrorMessage } from "../../../components/identity-labels";
import {
  ORDER_STATUS_BADGE,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
} from "../../../components/order-labels";
import { PageHeader } from "../../../components/page-header";
import { formatEuros } from "../../../components/price-labels";
import {
  CONSENT_PURPOSE_LABELS,
  CONSENT_SOURCE_LABELS,
  DSR_STATUS_BADGE,
  DSR_STATUS_LABELS,
  DSR_TYPE_LABELS,
  dueLabel,
  formatDay,
  formatMoment,
} from "../../../components/privacy-labels";
import {
  ResponsiveTable,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../../components/responsive-table";
import { requestOrigin, requireStaffActor } from "../../../server/actor";
import { ensureKernelConfigured } from "../../../server/kernel";

export const metadata = { title: "Customer · IGS-Pharma Platform" };

/** How many of a customer's orders the page lists (newest first). */
const ORDERS_SHOWN = 50;

/** A part of the page the reader may not hold the permission for: said plainly, never an error page. */
type Section<T> = { readonly ok: true; readonly value: T } | { readonly ok: false };

async function section<T>(permitted: boolean, load: () => Promise<T>): Promise<Section<T>> {
  if (!permitted) return { ok: false };
  try {
    return { ok: true, value: await load() };
  } catch (e) {
    if (!isDomainError(e)) throw e;
    return { ok: false };
  }
}

function Field({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-sm text-[var(--color-text-subtle)]">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function H2({ children }: { readonly children: ReactNode }) {
  return <h2 className="font-display text-xl font-semibold">{children}</h2>;
}

const notAllowed = (what: string) => (
  <p className="text-[var(--color-text-subtle)]">Your role doesn't let you see {what}.</p>
);

/**
 * One customer (igs-pharma#279): the account, their orders, their consents and open data requests.
 * Opening it is recorded in the audit trail (`identity.customer.viewed`). The consents and data
 * requests show only to who may read them in Privacy (this page never widens those permissions).
 */
export default async function CustomerPage({
  params,
}: {
  readonly params: Promise<{ id: string }>;
}) {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const { id } = await params;
  let customer: CustomerDetail | null = null;
  let error: string | null = null;
  try {
    customer = await viewCustomer({ userId: id }, actor, { origin: await requestOrigin() });
  } catch (e) {
    if (!isDomainError(e)) throw e;
    if (e.code === "identity.customer_not_found" || e.code === "kernel.validation_failed") {
      notFound();
    }
    error = e.code;
  }

  if (!customer) {
    return (
      <Container asChild size="lg">
        <main className="py-10">
          <Stack gap={6}>
            <PageHeader title="Customer" back={{ href: "/customers", label: "Customers" }} />
            <Alert variant="error" title="You can't see this customer">
              {identityErrorMessage(error ?? undefined)}
            </Alert>
          </Stack>
        </main>
      </Container>
    );
  }

  const can = (permission: Parameters<typeof hasPermission>[1]) =>
    hasPermission(actor.roles, permission);
  const [orders, consents, requests, appAuthSignIn] = await Promise.all([
    section(can(PERMISSIONS.orders.read), () =>
      listCustomerOrders({ customerId: id, pageSize: ORDERS_SHOWN }, actor),
    ),
    section<SubjectConsents>(can(PERMISSIONS.privacy.consentRead), () =>
      getConsents({ subjectRef: customer.email }, actor),
    ),
    section<readonly DsrListItem[]>(can(PERMISSIONS.privacy.dsrRead), async () =>
      (await listDsr({ subjectRef: customer.email, pageSize: 100 }, actor)).items.filter(
        (request) => !isFinalDsrStatus(request.status),
      ),
    ),
    customerAppAuthLastSignIns([id]).then((map) => map.get(id)),
  ]);
  const lastSignIn =
    appAuthSignIn && (!customer.lastSignInAt || appAuthSignIn > customer.lastSignInAt)
      ? appAuthSignIn
      : customer.lastSignInAt;
  const name = customerName(customer.name);

  return (
    <Container asChild size="lg">
      <main className="py-10 [overflow-wrap:anywhere]">
        <Stack gap={8}>
          <PageHeader
            title={name}
            description={customer.email}
            back={{ href: "/customers", label: "Customers" }}
            action={
              can(PERMISSIONS.customers.manage) ? (
                <CustomerActions
                  userId={customer.id}
                  name={name}
                  status={customer.status}
                  locale={customer.locale}
                />
              ) : null
            }
          />

          <section aria-labelledby="account-title" className="flex flex-col gap-3">
            <H2>
              <span id="account-title">Account</span>
            </H2>
            <dl className="grid gap-4 sm:grid-cols-3">
              <Field label="Status">
                <Badge
                  variant={CUSTOMER_STATUS_BADGE[customer.status]}
                  data-testid="customer-status"
                >
                  {CUSTOMER_STATUS_LABELS[customer.status]}
                </Badge>
              </Field>
              <Field label="E-mail address">
                {customer.email}{" "}
                <span className="text-sm text-[var(--color-text-subtle)]">
                  ({customer.emailVerified ? "confirmed" : "not confirmed yet"})
                </span>
              </Field>
              <Field label="Language">
                {CUSTOMER_LOCALE_LABELS[customer.locale] ?? customer.locale}
              </Field>
              <Field label="Registered">{formatMoment(customer.registeredAt)}</Field>
              <Field label="Last sign-in">
                {lastSignIn ? formatMoment(lastSignIn) : "none on record"}
              </Field>
            </dl>
          </section>

          <section aria-labelledby="orders-title" className="flex flex-col gap-3">
            <H2>
              <span id="orders-title">Orders</span>
            </H2>
            {!orders.ok ? (
              notAllowed("orders")
            ) : orders.value.items.length === 0 ? (
              <EmptyState title="No orders yet" data-testid="customer-orders-empty" />
            ) : (
              <>
                <OrdersTable items={orders.value.items} />
                {orders.value.total > orders.value.items.length ? (
                  <p className="text-sm text-[var(--color-text-subtle)]">
                    The newest {orders.value.items.length} of {orders.value.total} orders.
                  </p>
                ) : null}
              </>
            )}
          </section>

          <section aria-labelledby="consents-title" className="flex flex-col gap-3">
            <H2>
              <span id="consents-title">Consents</span>
            </H2>
            {!consents.ok ? (
              notAllowed("consents")
            ) : (
              <>
                <ul className="flex flex-col gap-1">
                  {consents.value.purposes.map(({ purpose, current }) => (
                    <li key={purpose}>
                      <span className="font-medium">{CONSENT_PURPOSE_LABELS[purpose]}:</span>{" "}
                      {current
                        ? `${current.granted ? "given" : "withdrawn"} on ${formatDay(current.at)} (${CONSENT_SOURCE_LABELS[current.source]})`
                        : "never asked"}
                    </li>
                  ))}
                </ul>
                <p className="text-sm text-[var(--color-text-subtle)]">
                  To record a change, use <Link href="/privacy/consents">Consents</Link>.
                </p>
              </>
            )}
          </section>

          <section aria-labelledby="requests-title" className="flex flex-col gap-3">
            <H2>
              <span id="requests-title">Open data requests</span>
            </H2>
            {!requests.ok ? (
              notAllowed("data requests")
            ) : requests.value.length === 0 ? (
              <p className="text-[var(--color-text-subtle)]">None open.</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {requests.value.map((request) => (
                  <li key={request.id} className="flex flex-wrap items-center gap-2">
                    <Link href={`/privacy/requests/${request.id}`}>
                      {DSR_TYPE_LABELS[request.type]}
                    </Link>
                    <Badge variant={DSR_STATUS_BADGE[request.status]}>
                      {DSR_STATUS_LABELS[request.status]}
                    </Badge>
                    {request.overdue ? <Badge variant="error">Overdue</Badge> : null}
                    {request.daysLeft !== null ? (
                      <span className="text-sm">{dueLabel(request.daysLeft)}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </Stack>
      </main>
    </Container>
  );
}

function OrdersTable({ items }: { readonly items: readonly CustomerOrderItem[] }) {
  return (
    <ResponsiveTable>
      <caption className="sr-only">Orders of this customer</caption>
      <TableHead>
        <TableRow className="border-b border-[var(--color-border-strong)]">
          {["Order", "Placed", "Status", "Payment", "Total"].map((label) => (
            <TableHeader key={label} scope="col" className="py-2 pr-4 font-semibold last:pr-0">
              {label}
            </TableHeader>
          ))}
        </TableRow>
      </TableHead>
      <TableBody>
        {items.map((order) => (
          <TableRow
            key={order.orderId}
            className="border-b border-[var(--color-border)]"
            data-testid="customer-order-row"
          >
            <TableCell label="Order" className="py-2 pr-4">
              <Link href={`/orders/${order.orderId}`}>{order.reference}</Link>
            </TableCell>
            <TableCell label="Placed" className="py-2 pr-4">
              {formatMoment(order.createdAt)}
            </TableCell>
            <TableCell label="Status" className="py-2 pr-4">
              <Badge variant={ORDER_STATUS_BADGE[order.status]}>
                {ORDER_STATUS_LABELS[order.status]}
              </Badge>
            </TableCell>
            <TableCell label="Payment" className="py-2 pr-4">
              {order.paymentStatus ? PAYMENT_STATUS_LABELS[order.paymentStatus] : "—"}
            </TableCell>
            <TableCell label="Total" className="py-2 tabular-nums">
              {formatEuros(order.totalCents)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </ResponsiveTable>
  );
}
