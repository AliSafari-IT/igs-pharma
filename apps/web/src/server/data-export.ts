import type { Actor } from "@igs/kernel";
import { getOwnAccount, getOwnDetails, getOwnTermsAcceptances } from "@igs/module-identity";
import { type InvoiceDocument, getOrderDocument, getOrderInvoicing } from "@igs/module-invoicing";
import { type OrderView, getOrder, listOwnOrders } from "@igs/module-orders";
import { getOwnConsents, listOwnDsr } from "@igs/module-privacy";

/**
 * "Download my data" (GDPR art. 15(3) and art. 20): a copy of what the customer's account holds, as
 * one JSON file, built from the same self-scoped queries the account pages use (each acts on the
 * signed-in customer only). Orders are capped at `MAX_ORDERS`, newest first; anything beyond, and
 * records the pharmacy keeps outside the account (for example pharmaceutical records), the customer
 * gets through an access request, which staff answer within one month.
 */
export const MAX_ORDERS = 500;
const PAGE = 50;

export const EXPORT_FORMAT = "igs-pharma.account-export.v1";

const order = (o: OrderView, invoices: readonly InvoiceDocument[]) => ({
  reference: o.reference,
  placedAt: o.createdAt.toISOString(),
  status: o.status,
  deliveryMethod: o.deliveryMethod,
  deliveryAddress: o.deliveryAddress,
  totalCents: o.totalCents,
  vatCents: o.vatCents,
  deliveryFeeCents: o.deliveryFeeCents,
  paymentStatus: o.paymentStatus,
  lines: o.lines.map((line) => ({
    cnk: line.cnk,
    name: line.name,
    quantity: line.quantity,
    unitPriceCents: line.unitPriceCents,
    lineTotalCents: line.lineTotalCents,
  })),
  // invoices on request and their credit notes (igs-pharma#309), with the name and address on them
  invoices: invoices.map((document) => ({
    type: document.type,
    number: document.reference,
    issuedOn: document.issuedOn,
    buyer: document.buyer,
    totalCents: document.totalCents,
    vatCents: document.vatCents,
  })),
});

export async function buildAccountExport(actor: Actor, now: Date = new Date()) {
  const [account, details, terms, consents, requests] = await Promise.all([
    getOwnAccount({}, actor),
    getOwnDetails({}, actor),
    getOwnTermsAcceptances({}, actor),
    getOwnConsents({}, actor),
    listOwnDsr({}, actor),
  ]);

  const orderIds: string[] = [];
  let total = 0;
  for (let page = 1; orderIds.length < MAX_ORDERS; page += 1) {
    const result = await listOwnOrders({ page, pageSize: PAGE }, actor);
    total = result.total;
    orderIds.push(...result.items.map((item) => item.orderId));
    if (result.items.length < PAGE) break;
  }
  const orders: ReturnType<typeof order>[] = [];
  for (const orderId of orderIds.slice(0, MAX_ORDERS)) {
    const invoices: InvoiceDocument[] = [];
    for (const { documentId } of (await getOrderInvoicing({ orderId }, actor)).documents) {
      invoices.push(await getOrderDocument({ orderId, documentId }, actor));
    }
    orders.push(order(await getOrder({ orderId }, actor), invoices));
  }

  return {
    format: EXPORT_FORMAT,
    exportedAt: now.toISOString(),
    account: {
      name: account.name,
      email: account.email,
      emailVerified: account.emailVerified,
      language: account.locale,
      phone: details.phone,
      birthDate: details.birthDate,
    },
    addresses: details.addresses.map((a) => ({
      label: a.label,
      street: a.street,
      houseNumber: a.houseNumber,
      box: a.box,
      postalCode: a.postalCode,
      city: a.city,
      country: a.country,
      primary: a.isPrimary,
    })),
    termsAccepted: terms.map((acceptance) => ({
      version: acceptance.termsVersion,
      language: acceptance.locale,
      at: acceptance.acceptedAt.toISOString(),
    })),
    orders,
    ordersOmitted: Math.max(0, total - orders.length),
    consents: consents.history.map((event) => ({
      purpose: event.purpose,
      granted: event.granted,
      policyVersion: event.policyVersion,
      source: event.source,
      at: event.at.toISOString(),
    })),
    privacyRequests: requests.map((r) => ({
      type: r.type,
      status: r.status,
      receivedAt: r.receivedAt.toISOString(),
      dueAt: r.dueAt.toISOString(),
      closedAt: r.closedAt?.toISOString() ?? null,
    })),
  };
}
