// Invoices on request and their credit notes (igs-pharma#309) on real Postgres: who may ask, what is
// refused, the numbers, the amounts, the credit note of a refund, and what the database never allows.
import { randomUUID } from "node:crypto";

import { type IsolatedDatabase, createIsolatedDatabase } from "@igs/db/testing";
import { isDomainError, registerEvents } from "@igs/kernel";
import { type KernelTestHandles, actors, configureKernelForTests } from "@igs/kernel/testing";
import { createAuditPort, registerAuditAction } from "@igs/module-audit";
import {
  createProductRegulated,
  registerAuditActions as registerCatalogAudit,
  setProductStatusRegulated,
} from "@igs/module-catalog";
import { loadRbacCatalogue } from "@igs/module-identity";
import {
  receiveStock,
  registerAuditActions as registerInventoryAudit,
} from "@igs/module-inventory";
import {
  OrderMailRequested,
  type PaymentProvider,
  type ProviderPaymentView,
  type ProviderRefundView,
  RefundCompleted,
  type RefundProvider,
  RefundRequested,
  decideReview,
  executeRefund,
  getOrderForStaff,
  newCartToken,
  placeOrder,
  registerAuditActions as registerOrdersAudit,
  setCartLine,
  settleSimulatedPayment,
  startCheckout,
  startPayment,
  startSimulatedPayment,
  syncPayment,
} from "@igs/module-orders";
import { registerAuditActions as registerPricingAudit, setPrice } from "@igs/module-pricing";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  INVOICING_ACTOR,
  getDocumentForStaff,
  getOrderDocument,
  getOrderInvoicing,
  getOrderInvoicingForStaff,
  handleRefundCompletedJobs,
  issueCreditNote,
  issueInvoice,
  listDocuments,
  registerAuditActions,
  requestInvoice,
  runCreditNoteReconciliation,
} from "../src";

let iso: IsolatedDatabase;
let kernel: KernelTestHandles;

const FLAGS = ["NEXT_PUBLIC_FEATURE_CART", "NEXT_PUBLIC_FEATURE_HOME_DELIVERY"];

async function savePharmacy() {
  await iso.sql`
    INSERT INTO pharmacy.details (key, name, legal_name, street, postal_code, city, phone, email,
      pharmacist_titular, authorisation_number, vat_number, opening_note_nl, opening_note_fr,
      opening_note_de, opening_note_en, confirmed, updated_by_type, updated_by_id)
    VALUES ('pharmacy', 'Demo Apotheek', 'Demo Pharma BV', 'Kerkstraat 1', '2000', 'Antwerpen',
      '+32 3 000 00 00', 'info@example.be', 'A. Pharmacist', '123456', 'BE 0739.742.487',
      '', '', '', '', true, 'user', 'test')
    ON CONFLICT (key) DO UPDATE SET legal_name = 'Demo Pharma BV', confirmed = true`;
}

beforeAll(async () => {
  for (const flag of FLAGS) process.env[flag] = "true";
  iso = await createIsolatedDatabase();
  await loadRbacCatalogue(iso.db);
  registerCatalogAudit(registerAuditAction);
  registerInventoryAudit(registerAuditAction);
  registerPricingAudit(registerAuditAction);
  registerOrdersAudit(registerAuditAction);
  registerAuditActions(registerAuditAction);
  registerEvents(RefundRequested, RefundCompleted, OrderMailRequested);
  await savePharmacy();
});
afterAll(async () => {
  for (const flag of FLAGS) delete process.env[flag];
  await iso?.drop();
});
beforeEach(async () => {
  kernel = configureKernelForTests({ db: iso.db, audit: createAuditPort() });
  kernel.clock.set(new Date());
  device ??= await product("BE_21", 1_299);
  medicine ??= await product("BE_6", 745);
});

const staff = (role: string) => actors.user({ id: randomUUID(), roles: [role], kind: "staff" });
const pharmacist = staff("pharmacist");
const owner = staff("owner");
const guest = actors.anonymous();
const contact = { name: "Demo Klant", email: "demo@example.be", phone: "+32470123456" };
const buyer = {
  name: "Šárka Łukasz",
  street: "Demostraat 12 bus 3",
  postalCode: "1000",
  city: "Brussel",
  country: "BE",
};

const made = new Map<string, ProviderPaymentView>();
const payments: PaymentProvider = {
  async createPayment(input) {
    const id = `tr_inv${made.size + 1}x${randomUUID().slice(0, 6)}`;
    const payment = {
      id,
      status: "open",
      amountCents: input.amountCents,
      currency: "EUR",
      checkoutUrl: `https://pay.example/${id}`,
    };
    made.set(id, payment);
    return payment;
  },
  async getPayment(id) {
    const payment = made.get(id);
    if (!payment) throw new Error("not found");
    return payment;
  },
};

/** A refund provider whose refunds are done at once. */
const refundsAtOnce: RefundProvider = {
  async createRefund(_paymentId, input): Promise<ProviderRefundView> {
    return {
      id: `re_${randomUUID().replaceAll("-", "").slice(0, 10)}`,
      status: "refunded",
      amountCents: input.amountCents,
      currency: "EUR",
      metadata: input.metadata,
    };
  },
  getRefund: () => Promise.reject(new Error("not used")),
  listRefunds: async () => [],
};

let nextCnk = 9_810_100;
async function product(vatClass: "BE_6" | "BE_21", amountCents: number): Promise<string> {
  const cnk = String(nextCnk++);
  const medicine = vatClass === "BE_6";
  const { productId } = await createProductRegulated(
    {
      cnk,
      productType: medicine ? "otc_medicine" : "medical_device",
      legalStatus: medicine ? "otc" : "general_sale",
      vatClass,
      approveContent: true,
      content: [
        { locale: "nl", name: `Product ${cnk}` },
        { locale: "fr", name: `Produit ${cnk}` },
      ],
    },
    pharmacist,
  );
  await setProductStatusRegulated({ productId, status: "active" }, pharmacist);
  await receiveStock(
    {
      productId,
      quantity: 100,
      ...(medicine ? { lotNumber: "T-1", expiryDate: "2099-12-31" } : {}),
    },
    owner,
  );
  await setPrice({ productId, amountCents }, owner);
  return productId;
}

let device: string;
let medicine: string;

/** A guest order, paid unless told otherwise. */
async function order(
  options: {
    readonly items?: readonly (readonly [productId: string, quantity: number])[];
    readonly delivery?: boolean;
    readonly payment?: "paid" | "none" | "simulated";
    readonly locale?: "nl" | "fr";
  } = {},
) {
  const token = newCartToken();
  for (const [productId, quantity] of options.items ?? [[device, 1]]) {
    await setCartLine({ cartToken: token, productId, quantity }, guest);
  }
  const { checkoutId } = await startCheckout(
    { cartToken: token, locale: options.locale ?? "nl" },
    guest,
  );
  const placed = await placeOrder(
    {
      cartToken: token,
      checkoutId,
      contact,
      ...(options.delivery
        ? {
            delivery: {
              method: "delivery" as const,
              address: { street: "Demostraat 12", postalCode: "1000", city: "Brussel" },
              expectedFeeCents: 495,
            },
          }
        : {}),
      ...(options.payment === "simulated" ? { paymentProvider: "simulated" as const } : {}),
    },
    guest,
  );
  const { orderId } = placed;
  if (options.payment === "simulated") {
    await startSimulatedPayment(orderId);
    await settleSimulatedPayment(orderId, "paid");
  } else if (options.payment !== "none") {
    const url = await startPayment(orderId, payments, { storefrontUrl: "https://shop.example" });
    const id = (url as string).split("/").at(-1) as string;
    made.set(id, { ...(made.get(id) as ProviderPaymentView), status: "paid" });
    await syncPayment(id, payments);
  }
  return { orderId, cartToken: token, statusToken: placed.statusToken as string };
}

/** The pharmacist refuses the medicine order and the money goes back. */
async function rejectAndRefund(orderId: string): Promise<string> {
  const { version } = await getOrderForStaff({ orderId }, owner);
  await decideReview({ orderId, decision: "rejected", expectedVersion: version }, pharmacist);
  const [refund] = await iso.sql<{ id: string }[]>`
    SELECT id FROM orders.refunds WHERE order_id = ${orderId}`;
  await executeRefund(refund?.id ?? "", refundsAtOnce);
  return refund?.id ?? "";
}

const codeOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    if (isDomainError(error)) return error.code;
    throw error;
  }
  return "ok";
};

describe("asking for an invoice", () => {
  it("copies the paid order: 6 %, 21 % and the delivery fee add up to its VAT", async () => {
    const { orderId, cartToken } = await order({
      items: [
        [device, 1],
        [medicine, 2],
      ],
      delivery: true,
    });
    expect(await getOrderInvoicing({ orderId, cartToken }, guest)).toEqual({
      documents: [],
      canRequest: true,
      refusal: null,
    });
    const issued = await requestInvoice({ orderId, cartToken, buyer }, guest);
    expect(issued).toMatchObject({ created: true });
    expect(issued.reference).toMatch(/^INV-[0-9]{4}-[0-9]{6}$/);

    const document = await getOrderDocument(
      { orderId, cartToken, documentId: issued.documentId },
      guest,
    );
    const paid = await getOrderForStaff({ orderId }, owner);
    expect(document).toMatchObject({
      type: "invoice",
      orderReference: paid.reference,
      locale: "nl",
      totalCents: 1_299 + 2 * 745 + 495,
      vatCents: paid.vatCents,
      seller: { name: "Demo Pharma BV", vatNumber: "BE 0739.742.487", country: "BE" },
      buyer,
      invoice: null,
    });
    expect(document.lines.map((line) => [line.kind, line.quantity, line.vatRateBp])).toEqual(
      expect.arrayContaining([
        ["product", 1, 2_100],
        ["product", 2, 600],
        ["delivery", 1, 2_100],
      ]),
    );
    expect(document.vatTotals.map((total) => total.vatRateBp)).toEqual([600, 2_100]);
    expect(document.vatTotals.reduce((sum, total) => sum + total.vatCents, 0)).toBe(paid.vatCents);
    expect(
      document.vatTotals.reduce((sum, total) => sum + total.baseCents + total.vatCents, 0),
    ).toBe(paid.totalCents);
  });

  it("gives the same invoice when asked twice, also at the same moment", async () => {
    const { orderId, cartToken } = await order();
    const both = await Promise.all([
      requestInvoice({ orderId, cartToken, buyer }, guest),
      requestInvoice({ orderId, cartToken, buyer: { ...buyer, name: "Someone Else" } }, guest),
    ]);
    const again = await requestInvoice({ orderId, cartToken, buyer }, guest);
    expect(new Set([...both, again].map((issued) => issued.reference)).size).toBe(1);
    expect(both.filter((issued) => issued.created)).toHaveLength(1);
    expect(again.created).toBe(false);
  });

  it("refuses an unpaid, a test and a refunded order", async () => {
    const unpaid = await order({ payment: "none" });
    expect(await codeOf(requestInvoice({ ...unpaid, buyer }, guest))).toBe(
      "invoicing.order_not_paid",
    );
    const test = await order({ payment: "simulated" });
    expect(await codeOf(requestInvoice({ ...test, buyer }, guest))).toBe(
      "invoicing.order_test_order",
    );
    const refunded = await order({ items: [[medicine, 1]] });
    await rejectAndRefund(refunded.orderId);
    expect(await codeOf(requestInvoice({ ...refunded, buyer }, guest))).toBe(
      "invoicing.order_refunded",
    );
    expect(await getOrderInvoicing(refunded, guest)).toMatchObject({
      canRequest: false,
      refusal: "refunded",
    });
  });

  it("checks the buyer, field by field", async () => {
    const mine = await order();
    const error = await requestInvoice(
      { ...mine, buyer: { ...buyer, name: "", postalCode: "0" } },
      guest,
    ).catch((e: unknown) => e);
    expect(isDomainError(error) && error.code).toBe("invoicing.buyer_invalid");
    expect(isDomainError(error) && error.fields).toEqual([
      { path: "buyer.name", code: "required" },
      { path: "buyer.postalCode", code: "invalid" },
    ]);
  });

  it("makes none while the pharmacy's own details are stand-ins or not confirmed", async () => {
    const mine = await order();
    try {
      await iso.sql`UPDATE pharmacy.details SET legal_name = '[company legal name]'`;
      const notReady = "invoicing.seller_not_ready";
      expect(await codeOf(requestInvoice({ ...mine, buyer }, guest))).toBe(notReady);
      await iso.sql`UPDATE pharmacy.details SET legal_name = 'Demo Pharma BV', confirmed = false`;
      expect(await codeOf(requestInvoice({ ...mine, buyer }, guest))).toBe(notReady);
    } finally {
      await savePharmacy();
    }
  });
});

describe("who may", () => {
  it("only whoever can open the order: its cart cookie or its status link", async () => {
    const mine = await order();
    const { documentId } = await requestInvoice({ ...mine, cartToken: undefined, buyer }, guest);
    const other = await order();
    const customer = actors.user({ id: randomUUID(), roles: ["customer"], kind: "customer" });
    const orderId = mine.orderId;
    for (const [actor, access] of [
      [guest, { orderId, cartToken: other.cartToken }],
      [guest, { orderId, statusToken: other.statusToken }],
      [guest, { orderId }],
      [customer, { orderId }],
    ] as const) {
      expect(await codeOf(requestInvoice({ ...access, buyer }, actor))).toBe(
        "orders.order_not_found",
      );
      expect(await codeOf(getOrderInvoicing(access, actor))).toBe("orders.order_not_found");
      expect(await codeOf(getOrderDocument({ ...access, documentId }, actor))).toBe(
        "orders.order_not_found",
      );
    }
    // their own order does not open someone else's document
    expect(await codeOf(getOrderDocument({ ...other, documentId }, guest))).toBe(
      "invoicing.document_not_found",
    );
  });

  it("the owner and the titular issue; the pharmacist and customer service only read", async () => {
    const { orderId } = await order();
    for (const role of ["pharmacist", "customer_service", "pharmacy_assistant", "content_editor"]) {
      expect(await codeOf(issueInvoice({ orderId, buyer }, staff(role))), role).toBe(
        "kernel.forbidden",
      );
    }
    const { documentId } = await issueInvoice({ orderId, buyer }, staff("pharmacist_titular"));
    for (const role of ["owner", "pharmacist_titular", "pharmacist", "customer_service"]) {
      expect(await codeOf(getDocumentForStaff({ documentId }, staff(role))), role).toBe("ok");
    }
    for (const actor of [staff("pharmacy_assistant"), staff("content_editor"), guest]) {
      expect(await codeOf(getDocumentForStaff({ documentId }, actor))).toBe("kernel.forbidden");
      expect(await codeOf(listDocuments({}, actor))).toBe("kernel.forbidden");
      expect(await codeOf(getOrderInvoicingForStaff({ orderId }, actor))).toBe("kernel.forbidden");
    }
    expect(await codeOf(issueCreditNote({ refundId: randomUUID() }, owner))).toBe(
      "kernel.forbidden",
    );
  });
});

describe("the numbers", () => {
  it("20 invoices at the same moment get 20 numbers without a gap or a double", async () => {
    const orders = [];
    for (let i = 0; i < 20; i++) orders.push(await order());
    const before = await iso.sql<{ n: number }[]>`
      SELECT coalesce(max(number), 0)::int AS n FROM invoicing.documents WHERE type = 'invoice'`;
    const start = before[0]?.n ?? 0;
    const issued = await Promise.all(
      orders.map((mine) => requestInvoice({ ...mine, buyer }, guest)),
    );
    const numbers = issued
      .map((document) => Number(document.reference.slice(-6)))
      .sort((a, b) => a - b);
    expect(numbers).toEqual(Array.from({ length: 20 }, (_, i) => start + 1 + i));
  }, 60_000);

  it("a failure gives its number back", async () => {
    const mine = await order();
    const first = await requestInvoice({ ...(await order()), buyer }, guest);
    // the document is written, then the audit entry fails: the whole transaction goes
    configureKernelForTests({
      db: iso.db,
      audit: { record: () => Promise.reject(new Error("the audit trail is down")) },
    }).clock.set(new Date());
    await expect(requestInvoice({ ...mine, buyer }, guest)).rejects.toThrow();
    configureKernelForTests({ db: iso.db, audit: createAuditPort() }).clock.set(new Date());
    expect((await getOrderInvoicing(mine, guest)).documents).toEqual([]);
    const next = await requestInvoice({ ...mine, buyer }, guest);
    expect(Number(next.reference.slice(-6))).toBe(Number(first.reference.slice(-6)) + 1);
  });

  it("each year starts again at 1, by the clock in Brussels", async () => {
    for (const month of ["2030-12", "2031-01"]) {
      const [year, m] = month.split("-");
      await iso.sql.unsafe(`CREATE TABLE audit.events_y${year}m${m} PARTITION OF audit.events
        FOR VALUES FROM ('${month}-01') TO ('${month}-01'::date + interval '1 month')`);
    }
    const mine = await order();
    kernel.clock.set(new Date("2030-12-31T23:30:00Z")); // already 2031 in Brussels
    const issued = await requestInvoice({ ...mine, buyer }, guest);
    expect(issued.reference).toBe("INV-2031-000001");
    const document = await getDocumentForStaff({ documentId: issued.documentId }, owner);
    expect(document.issuedOn).toBe("2031-01-01");
    // one that was dated a moment earlier but numbered later keeps the dates in order
    const next = await order();
    kernel.clock.set(new Date("2031-01-02T10:00:00Z"));
    const second = await requestInvoice({ ...next, buyer }, guest);
    const third = await order();
    kernel.clock.set(new Date("2031-01-01T10:00:00Z"));
    const late = await requestInvoice({ ...third, buyer }, guest);
    expect([second.reference, late.reference]).toEqual(["INV-2031-000002", "INV-2031-000003"]);
    expect((await getDocumentForStaff({ documentId: late.documentId }, owner)).issuedOn).toBe(
      "2031-01-02",
    );
  });
});

describe("the credit note", () => {
  it("a completed refund makes one, for the whole invoice, however often the job runs", async () => {
    const mine = await order({
      items: [
        [device, 1],
        [medicine, 2],
      ],
      locale: "fr",
    });
    const invoice = await requestInvoice({ ...mine, buyer }, guest);
    const refundId = await rejectAndRefund(mine.orderId);
    const events = await iso.sql<{ payload: Record<string, unknown> }[]>`
      SELECT payload FROM system.outbox WHERE topic = 'orders.refund.completed'
        AND payload->>'refundId' = ${refundId}`;
    expect(events.map((event) => event.payload)).toEqual([{ refundId, orderId: mine.orderId }]);

    const job = { data: { eventId: randomUUID(), payload: events[0]?.payload } };
    await Promise.all([handleRefundCompletedJobs([job]), handleRefundCompletedJobs([job, job])]);
    const { documents, canRequest } = await getOrderInvoicing(mine, guest);
    expect(canRequest).toBe(false);
    expect(documents.map((document) => document.type)).toEqual(["invoice", "credit_note"]);

    const original = await getDocumentForStaff({ documentId: invoice.documentId }, owner);
    const note = await getDocumentForStaff({ documentId: documents[1]?.documentId ?? "" }, owner);
    expect(note.reference).toMatch(/^CRN-/);
    expect(note.invoice).toEqual({
      reference: invoice.reference,
      issuedOn: original.issuedOn,
    });
    const { seller, buyer: to, lines, vatTotals, totalCents, vatCents, locale } = original;
    expect(note).toMatchObject({
      seller,
      buyer: to,
      lines,
      vatTotals,
      totalCents,
      vatCents,
      locale,
    });
    expect(await listDocuments({ type: "credit_note" }, owner)).toMatchObject({
      total: 1,
      items: [{ reference: note.reference, invoiceReference: invoice.reference }],
    });
  });

  it("the nightly check makes the one a lost job left out; no invoice, no credit note", async () => {
    const mine = await order({ items: [[medicine, 1]] });
    await requestInvoice({ ...mine, buyer }, guest);
    await rejectAndRefund(mine.orderId);
    const without = await order({ items: [[medicine, 1]] });
    const refundId = await rejectAndRefund(without.orderId);
    expect(await issueCreditNote({ refundId }, INVOICING_ACTOR)).toBeNull();
    expect(await issueCreditNote({ refundId: randomUUID() }, INVOICING_ACTOR)).toBeNull();
    expect(await runCreditNoteReconciliation()).toEqual({ created: 1, failed: 0 });
    expect(await runCreditNoteReconciliation()).toEqual({ created: 0, failed: 0 });
    expect((await getOrderInvoicing(mine, guest)).documents).toHaveLength(2);
  });

  it("drops a payload it can't read", async () => {
    await expect(
      handleRefundCompletedJobs([{ data: { payload: { refundId: "x" } } }, { data: null }]),
    ).resolves.toBeUndefined();
  });
});

describe("what the database never allows, as the app's own role", () => {
  const asApp = (statement: string) =>
    iso.sql.begin(async (sql) => {
      await sql`SET LOCAL ROLE igs_app`;
      await sql.unsafe(statement);
      await sql`SET CONSTRAINTS ALL IMMEDIATE`;
    });
  /** The same as the administrative role, so the triggers answer instead of the missing grant. */
  const asAdmin = (statement: string) =>
    iso.sql.begin(async (sql) => {
      await sql.unsafe(statement);
      await sql`SET CONSTRAINTS ALL IMMEDIATE`;
    });

  it("changing or deleting a document, a line, a VAT total or a counter", async () => {
    await requestInvoice({ ...(await order()), buyer }, guest);
    for (const table of ["documents", "document_lines", "vat_totals"]) {
      const column = table === "documents" ? "total_cents" : "vat_cents";
      for (const statement of [
        `UPDATE invoicing.${table} SET ${column} = ${column}`,
        `DELETE FROM invoicing.${table}`,
        `TRUNCATE invoicing.${table} CASCADE`,
      ]) {
        await expect(asApp(statement), statement).rejects.toThrow(/permission denied/);
        await expect(asAdmin(statement), statement).rejects.toThrow(/issued documents are final/);
      }
    }
    await expect(asApp("DELETE FROM invoicing.counters")).rejects.toThrow(/permission denied/);
    await expect(asAdmin("DELETE FROM invoicing.counters")).rejects.toThrow(/are final/);
  });

  it("skipping a number, taking one without a document, or a line added later", async () => {
    await requestInvoice({ ...(await order()), buyer }, guest);
    const series = "WHERE type = 'invoice' AND year < 2030";
    for (const step of ["+ 2", "- 1", ""]) {
      await expect(
        asApp(`UPDATE invoicing.counters SET last_number = last_number ${step} ${series}`),
      ).rejects.toThrow(/goes up by one/);
    }
    await expect(
      asApp(`UPDATE invoicing.counters SET last_number = last_number + 1 ${series}`),
    ).rejects.toThrow(/has no document/);
    await expect(
      asApp("INSERT INTO invoicing.counters (type, year, last_number) VALUES ('invoice', 2040, 7)"),
    ).rejects.toThrow(/starts at 1/);
    await expect(
      asApp(`INSERT INTO invoicing.document_lines
        SELECT id, 99, 'product', 'Extra', '1234567', 1, 600, 0, 0, 0
        FROM invoicing.documents LIMIT 1`),
    ).rejects.toThrow(/does not add up/);
  });
});

describe("the trail", () => {
  it("audits ids, numbers and amounts, never who bought what", async () => {
    const mine = await order();
    const issued = await requestInvoice({ ...mine, buyer }, guest);
    const rows = await iso.sql<{ action: string; data: Record<string, unknown> }[]>`
      SELECT action, data FROM audit.events
      WHERE entity_id = ${mine.orderId} AND action LIKE 'invoicing.%'`;
    expect(rows).toEqual([
      {
        action: "invoicing.invoice.issued",
        data: {
          documentId: issued.documentId,
          reference: issued.reference,
          orderId: mine.orderId,
          totalCents: 1_299,
          vatCents: 225,
        },
      },
    ]);
  });

  it("staff find a document by its number, its order or its buyer", async () => {
    const mine = await order();
    const issued = await requestInvoice(
      { ...mine, buyer: { ...buyer, name: "100% Zoekbaar" } },
      guest,
    );
    const { reference } = await getOrderForStaff({ orderId: mine.orderId }, owner);
    for (const search of [issued.reference, reference, "100% zoek"]) {
      const { items, total } = await listDocuments({ search }, owner);
      expect([total, items[0]?.documentId], search).toEqual([1, issued.documentId]);
    }
    expect((await listDocuments({ search: "%" }, owner)).total).toBe(1);
  });
});
