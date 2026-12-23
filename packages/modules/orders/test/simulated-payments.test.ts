// The TEST payment of the preview before launch against real Postgres: starting it once, every
// outcome the shopper can pick (paid, failed, canceled, expired, pending, authorized, the wrong
// amount), that Mollie, the reconciliation and a real refund never touch it, and that it expires with
// its order.
import { randomUUID } from "node:crypto";

import { type IsolatedDatabase, createIsolatedDatabase } from "@igs/db/testing";
import { type Actor, isDomainError, registerEvents } from "@igs/kernel";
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
import { registerAuditActions as registerPricingAudit, setPrice } from "@igs/module-pricing";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  CHECKOUT_HOLD_MINUTES,
  OrderMailRequested,
  PAYMENTS_ACTOR,
  type PaymentProvider,
  RefundCompleted,
  RefundRequested,
  SIMULATED_OUTCOMES,
  UNPAID_ORDER_HOURS,
  advanceOrder,
  decideReview,
  executeRefund,
  expireUnpaidOrders,
  getCart,
  getOrder,
  getOrderForStaff,
  getOrderPayment,
  listUnsettledRefunds,
  newCartToken,
  placeOrder,
  recordPaymentStatus,
  registerAuditActions,
  runPaymentReconciliation,
  setCartLine,
  settleSimulatedPayment,
  simulatedOutcomesFrom,
  startCheckout,
  startPayment,
  startSimulatedPayment,
} from "../src";

let iso: IsolatedDatabase;
let kernel: KernelTestHandles;
let t0: Date;

beforeAll(async () => {
  iso = await createIsolatedDatabase();
  await loadRbacCatalogue(iso.db);
  registerCatalogAudit(registerAuditAction);
  registerInventoryAudit(registerAuditAction);
  registerPricingAudit(registerAuditAction);
  registerAuditActions(registerAuditAction);
  registerEvents(OrderMailRequested, RefundRequested, RefundCompleted);
});
afterAll(async () => {
  await iso?.drop();
});
beforeEach(() => {
  kernel = configureKernelForTests({ db: iso.db, audit: createAuditPort() });
  t0 = new Date();
  kernel.clock.set(t0);
});

const MINUTE = 60_000;
const at = (ms: number) => new Date(t0.getTime() + ms);
const pharmacist = actors.user({ id: randomUUID(), roles: ["pharmacist"], kind: "staff" });
const owner = actors.user({ id: randomUUID(), roles: ["owner"], kind: "staff" });
const guest = () => actors.anonymous();
const contact = { name: "Demo Klant", email: "demo@example.be", phone: "+32470123456" };
const urls = { storefrontUrl: "https://shop.example" };

/** A Mollie that must never be reached: every call fails the test. */
const untouchable: PaymentProvider = {
  async createPayment() {
    throw new Error("Mollie was asked to create a payment for a test payment");
  },
  async getPayment() {
    throw new Error("Mollie was asked about a test payment");
  },
};

const runtime = () =>
  ({
    db: iso.db,
    now: () => new Date(),
    metrics: { increment: () => {} },
    logger: { error: () => {}, info: () => {}, warn: () => {} },
  }) as never;

let nextCnk = 9_640_100;

async function product(options: { medicine?: boolean; stock?: number } = {}): Promise<string> {
  const cnk = String(nextCnk++);
  const medicine = options.medicine ?? false;
  const { productId } = await createProductRegulated(
    {
      cnk,
      productType: medicine ? "otc_medicine" : "medical_device",
      legalStatus: medicine ? "otc" : "general_sale",
      vatClass: medicine ? "BE_6" : "BE_21",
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
      quantity: options.stock ?? 10,
      ...(medicine ? { lotNumber: "T-1", expiryDate: "2099-12-31" } : {}),
    },
    owner,
  );
  await setPrice({ productId, amountCents: 1_000 }, owner);
  return productId;
}

/** A guest who placed a TEST order (the preview) for `quantity` of a product; `mollie`: a real one. */
async function placedOrder(
  options: { medicine?: boolean; quantity?: number; mollie?: boolean } = {},
) {
  const productId = await product(options);
  const token = newCartToken();
  const actor = guest();
  await setCartLine({ cartToken: token, productId, quantity: options.quantity ?? 1 }, actor);
  const { checkoutId } = await startCheckout({ cartToken: token, locale: "fr" }, actor);
  const { orderId, paymentId } = await placeOrder(
    {
      cartToken: token,
      checkoutId,
      contact,
      paymentProvider: options.mollie ? "mollie" : "simulated",
    },
    actor,
  );
  return { productId, token, actor, checkoutId, orderId, paymentId };
}

const holdsOf = (checkoutId: string) =>
  iso.sql<{ kind: string; status: string }[]>`
    SELECT kind, status FROM inventory.reservations WHERE holder_ref = ${`checkout:${checkoutId}`}`;

const codeOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    if (isDomainError(error)) return error.code;
    throw error;
  }
  return "ok";
};

const orderStatus = async (token: string, orderId: string, actor: Actor) =>
  (await getOrder({ cartToken: token, orderId }, actor)).status;

describe("starting a test payment", () => {
  it("opens one simulated payment per order payment, and Mollie never sees it", async () => {
    const { orderId, token, actor } = await placedOrder();
    expect(await startSimulatedPayment(orderId)).toBe(true);
    const payment = await getOrderPayment({ orderId }, PAYMENTS_ACTOR);
    expect(payment).toMatchObject({ provider: "simulated", status: "open", checkoutUrl: null });
    expect(payment.providerPaymentId).toMatch(/^tr_sim[0-9a-f]{32}$/);
    // pressing "Pay now" again resumes the same one
    expect(await startSimulatedPayment(orderId)).toBe(true);
    expect((await getOrderPayment({ orderId }, PAYMENTS_ACTOR)).providerPaymentId).toBe(
      payment.providerPaymentId,
    );
    const view = await getOrder({ cartToken: token, orderId }, actor);
    expect(view).toMatchObject({ paymentStatus: "open", paymentProvider: "simulated" });
    // Mollie's "Pay now" leaves a test payment alone
    expect(await startPayment(orderId, untouchable, urls)).toBeNull();
  });

  it("is refused once settled, and a Mollie order is never simulated", async () => {
    const { orderId } = await placedOrder();
    await startSimulatedPayment(orderId);
    await settleSimulatedPayment(orderId, "failed");
    expect(await startSimulatedPayment(orderId)).toBe(false);

    const mollie = await placedOrder({ mollie: true });
    expect(await startSimulatedPayment(mollie.orderId)).toBe(false);
    expect((await getOrderPayment({ orderId: mollie.orderId }, PAYMENTS_ACTOR)).status).toBe(
      "created",
    );
    expect(await codeOf(settleSimulatedPayment(mollie.orderId, "paid"))).toBe(
      "orders.payment_not_simulated",
    );
  });

  it("cannot be settled before it was started", async () => {
    const { orderId } = await placedOrder();
    expect(await codeOf(settleSimulatedPayment(orderId, "paid"))).toBe(
      "orders.payment_not_simulated",
    );
  });
});

describe("the outcomes the shopper picks", () => {
  it("paid: a medicine goes to the pharmacist, the stock goes back (a test order takes none), the cart is emptied", async () => {
    const { orderId, token, actor, checkoutId } = await placedOrder({ medicine: true });
    await startSimulatedPayment(orderId);
    expect(await settleSimulatedPayment(orderId, "paid")).toMatchObject({
      paymentStatus: "paid",
      orderStatus: "in_review",
      changed: true,
    });
    expect(await holdsOf(checkoutId)).toEqual([{ kind: "hold", status: "released" }]);
    expect((await getCart({ cartToken: token }, actor)).lines).toEqual([]);
    // a second "paid" (a double click) changes nothing
    expect((await settleSimulatedPayment(orderId, "paid")).changed).toBe(false);
  });

  let minutes = 0;
  /** Pending test order of `quantity`, cart edited a minute later by `edit`, then paid: the cart. */
  async function cartAfter(
    quantity: number,
    edit: (cart: { token: string; actor: Actor; productId: string }) => Promise<void>,
  ) {
    kernel.clock.set(at(++minutes * MINUTE));
    const placed = await placedOrder({ quantity });
    await startSimulatedPayment(placed.orderId);
    await settleSimulatedPayment(placed.orderId, "pending");
    kernel.clock.set(at(++minutes * MINUTE));
    await edit(placed);
    await settleSimulatedPayment(placed.orderId, "paid");
    const lines = (await getCart({ cartToken: placed.token }, placed.actor)).lines;
    return { productId: placed.productId, lines: lines.map((l) => [l.productId, l.quantity]) };
  }

  it("paid: an untouched cart is emptied", async () => {
    expect((await cartAfter(2, async () => {})).lines).toEqual([]);
  });

  it("paid: another product added since stays", async () => {
    let other = "";
    const { lines } = await cartAfter(1, async ({ token, actor }) => {
      other = await product();
      await setCartLine({ cartToken: token, productId: other, quantity: 1 }, actor);
    });
    expect(lines).toEqual([[other, 1]]);
  });

  it("paid: a line edited since stays as the shopper left it", async () => {
    // more of it
    const more = await cartAfter(2, async ({ token, actor, productId }) => {
      await setCartLine({ cartToken: token, productId, quantity: 3 }, actor);
    });
    expect(more.lines).toEqual([[more.productId, 3]]);
    // down to one, then back up to two
    const back = await cartAfter(2, async ({ token, actor, productId }) => {
      await setCartLine({ cartToken: token, productId, quantity: 1 }, actor);
      await setCartLine({ cartToken: token, productId, quantity: 2 }, actor);
    });
    expect(back.lines).toEqual([[back.productId, 2]]);
    // removed, then added again
    const again = await cartAfter(1, async ({ token, actor, productId }) => {
      await setCartLine({ cartToken: token, productId, quantity: 0 }, actor);
      await setCartLine({ cartToken: token, productId, quantity: 1 }, actor);
    });
    expect(again.lines).toEqual([[again.productId, 1]]);
  });

  it("paid: a line edited in the same instant the order was placed stays", async () => {
    const productId = await product();
    const token = newCartToken();
    const actor = guest();
    await setCartLine({ cartToken: token, productId, quantity: 2 }, actor);
    const { checkoutId } = await startCheckout({ cartToken: token, locale: "fr" }, actor);
    // placed a moment after the checkout started, and the line edited at that very instant
    kernel.clock.set(at(1));
    const { orderId } = await placeOrder(
      { cartToken: token, checkoutId, contact, paymentProvider: "simulated" },
      actor,
    );
    await setCartLine({ cartToken: token, productId, quantity: 1 }, actor);
    await setCartLine({ cartToken: token, productId, quantity: 2 }, actor);
    await startSimulatedPayment(orderId);
    await settleSimulatedPayment(orderId, "paid");
    expect(
      (await getCart({ cartToken: token }, actor)).lines.map((line) => [
        line.productId,
        line.quantity,
      ]),
    ).toEqual([[productId, 2]]);
  });

  it("paid without a medicine: ready to prepare", async () => {
    const { orderId, token, actor } = await placedOrder();
    await startSimulatedPayment(orderId);
    await settleSimulatedPayment(orderId, "paid");
    expect(await orderStatus(token, orderId, actor)).toBe("ready_to_prepare");
  });

  for (const outcome of ["failed", "canceled", "expired"] as const) {
    it(`${outcome}: the order is cancelled, the stock goes back, the cart stays`, async () => {
      const { orderId, token, actor, checkoutId } = await placedOrder();
      await startSimulatedPayment(orderId);
      expect(await settleSimulatedPayment(orderId, outcome)).toMatchObject({
        paymentStatus: outcome,
        orderStatus: "cancelled",
      });
      expect(await holdsOf(checkoutId)).toEqual([{ kind: "hold", status: "released" }]);
      expect((await getCart({ cartToken: token }, actor)).lines).toHaveLength(1);
      // a late "paid" is not forward: ignored
      expect((await settleSimulatedPayment(orderId, "paid")).changed).toBe(false);
      expect(await orderStatus(token, orderId, actor)).toBe("cancelled");
    });
  }

  it("paid after the stock holds lapsed: still paid, never stock-short (a test order takes no stock)", async () => {
    const { orderId, token, actor } = await placedOrder();
    await startSimulatedPayment(orderId);
    await settleSimulatedPayment(orderId, "pending");
    kernel.clock.set(at((CHECKOUT_HOLD_MINUTES + 5) * MINUTE));
    expect((await settleSimulatedPayment(orderId, "paid")).orderStatus).toBe("ready_to_prepare");
    expect(await orderStatus(token, orderId, actor)).toBe("ready_to_prepare");
  });

  it("pending, then authorized, then paid: the order waits until the end", async () => {
    const { orderId, token, actor } = await placedOrder();
    await startSimulatedPayment(orderId);
    await settleSimulatedPayment(orderId, "pending");
    expect(await orderStatus(token, orderId, actor)).toBe("pending_payment");
    // the test payment page can be opened again to finish it
    expect(await startSimulatedPayment(orderId)).toBe(true);
    await settleSimulatedPayment(orderId, "authorized");
    expect((await getOrder({ cartToken: token, orderId }, actor)).paymentStatus).toBe("authorized");
    // older news is ignored
    expect((await settleSimulatedPayment(orderId, "pending")).changed).toBe(false);
    await settleSimulatedPayment(orderId, "paid");
    expect(await orderStatus(token, orderId, actor)).toBe("ready_to_prepare");
  });

  it("the wrong amount is refused and nothing moves", async () => {
    const { orderId, token, actor } = await placedOrder();
    await startSimulatedPayment(orderId);
    expect(await codeOf(settleSimulatedPayment(orderId, "wrongAmount"))).toBe(
      "orders.payment_amount_mismatch",
    );
    const view = await getOrder({ cartToken: token, orderId }, actor);
    expect(view).toMatchObject({ status: "pending_payment", paymentStatus: "open" });
    // the shopper can still pay
    await settleSimulatedPayment(orderId, "paid");
    expect(await orderStatus(token, orderId, actor)).toBe("ready_to_prepare");
  });

  it("offers only the outcomes that still move the payment forward", () => {
    expect(simulatedOutcomesFrom("open")).toEqual(SIMULATED_OUTCOMES);
    expect(simulatedOutcomesFrom("pending")).toEqual([
      "paid",
      "failed",
      "canceled",
      "expired",
      "authorized",
      "wrongAmount",
    ]);
    expect(simulatedOutcomesFrom("authorized")).toEqual([
      "paid",
      "failed",
      "canceled",
      "expired",
      "wrongAmount",
    ]);
    for (const ended of ["created", "paid", "failed", "canceled", "expired"] as const) {
      expect(simulatedOutcomesFrom(ended)).toEqual([]);
    }
  });
});

describe("reconciliation, expiry and refunds", () => {
  it("the reconciliation never asks Mollie about a test payment", async () => {
    const { orderId, token, actor } = await placedOrder();
    await startSimulatedPayment(orderId);
    await settleSimulatedPayment(orderId, "pending");
    kernel.clock.set(at(30 * MINUTE));
    expect(await runPaymentReconciliation(untouchable, runtime())).toMatchObject({
      synced: 0,
      failed: 0,
    });
    expect(await orderStatus(token, orderId, actor)).toBe("pending_payment");
  });

  it(`an open test payment expires with its order after ${UNPAID_ORDER_HOURS} hours`, async () => {
    const { orderId, token, actor, checkoutId } = await placedOrder();
    await startSimulatedPayment(orderId);
    kernel.clock.set(at(UNPAID_ORDER_HOURS * 60 * MINUTE));
    await runPaymentReconciliation(null, runtime());
    expect(await orderStatus(token, orderId, actor)).toBe("expired");
    expect((await holdsOf(checkoutId)).map((h) => h.status)).toEqual(["released"]);
    expect(await startSimulatedPayment(orderId)).toBe(false);
  });

  it("an expired order ends its open test payment: a test page left open can no longer pay it", async () => {
    const { orderId, token, actor } = await placedOrder();
    await startSimulatedPayment(orderId);
    await settleSimulatedPayment(orderId, "pending");
    kernel.clock.set(at(UNPAID_ORDER_HOURS * 60 * MINUTE));
    await expireUnpaidOrders({}, PAYMENTS_ACTOR);
    expect((await getOrderPayment({ orderId }, PAYMENTS_ACTOR)).status).toBe("expired");
    expect(await settleSimulatedPayment(orderId, "paid")).toMatchObject({
      changed: false,
      paymentStatus: "expired",
      orderStatus: "expired",
    });
    expect(await orderStatus(token, orderId, actor)).toBe("expired");
  });

  it("an order that expired before its first Pay now is not opened", async () => {
    const { orderId } = await placedOrder();
    kernel.clock.set(at(UNPAID_ORDER_HOURS * 60 * MINUTE));
    await expireUnpaidOrders({}, PAYMENTS_ACTOR);
    expect(await startSimulatedPayment(orderId)).toBe(false);
    expect((await getOrderPayment({ orderId }, PAYMENTS_ACTOR)).providerPaymentId).toBeNull();
  });

  it("a test payment is refunded by the simulation, also without a payment provider", async () => {
    const { orderId } = await placedOrder({ medicine: true });
    await startSimulatedPayment(orderId);
    await settleSimulatedPayment(orderId, "paid");
    // the pharmacist's refusal requests the refund
    const { version } = await getOrderForStaff({ orderId }, owner);
    await decideReview({ orderId, decision: "rejected", expectedVersion: version }, pharmacist);
    const [requested] = await iso.sql<{ id: string }[]>`
      SELECT id FROM orders.refunds WHERE order_id = ${orderId}`;
    const refundId = requested?.id as string;
    expect(await executeRefund(refundId, null)).toMatchObject({
      status: "refunded",
      changed: true,
    });
    const [row] = await iso.sql<{ status: string; provider_refund_id: string }[]>`
      SELECT status, provider_refund_id FROM orders.refunds WHERE id = ${refundId}`;
    expect(row).toEqual({
      status: "refunded",
      provider_refund_id: expect.stringMatching(/^re_sim/),
    });
    expect(await executeRefund(refundId, null)).toMatchObject({ changed: false });
  });

  it("without a payment provider, only test refunds are listed, before the batch limit", async () => {
    const real = await placedOrder({ medicine: true, mollie: true });
    // a real paid order (as Mollie would have said), rejected: its refund waits for a provider
    await iso.sql`UPDATE orders.payments SET provider_payment_id = 'tr_realpay1234', status = 'open'
      WHERE order_id = ${real.orderId}`;
    await recordPaymentStatus(
      { providerPaymentId: "tr_realpay1234", status: "paid", amountCents: 1_000, currency: "EUR" },
      PAYMENTS_ACTOR,
    );
    const realVersion = (await getOrderForStaff({ orderId: real.orderId }, owner)).version;
    await decideReview(
      { orderId: real.orderId, decision: "rejected", expectedVersion: realVersion },
      pharmacist,
    );
    const test = await placedOrder({ medicine: true });
    await startSimulatedPayment(test.orderId);
    await settleSimulatedPayment(test.orderId, "paid");
    const testVersion = (await getOrderForStaff({ orderId: test.orderId }, owner)).version;
    await decideReview(
      { orderId: test.orderId, decision: "rejected", expectedVersion: testVersion },
      pharmacist,
    );
    kernel.clock.set(at(20 * MINUTE));
    const ids = async (simulatedOnly: boolean) => {
      const listed = await listUnsettledRefunds(
        { quietMinutes: 10, limit: 1, simulatedOnly },
        PAYMENTS_ACTOR,
      );
      const rows = await iso.sql<{ order_id: string }[]>`
        SELECT order_id FROM orders.refunds WHERE id = ANY(${listed as string[]})`;
      return rows.map((row) => row.order_id);
    };
    // the older real refund fills a batch of one; only test refunds are asked for without a provider
    expect(await ids(false)).toEqual([real.orderId]);
    expect(await ids(true)).toEqual([test.orderId]);
  });
});

describe("staff", () => {
  it("see a test order, and can never prepare or hand it over", async () => {
    const { orderId } = await placedOrder();
    await startSimulatedPayment(orderId);
    await settleSimulatedPayment(orderId, "paid");
    const view = await getOrderForStaff({ orderId }, owner);
    expect(view).toMatchObject({ status: "ready_to_prepare", testOrder: true });
    expect(
      await codeOf(
        advanceOrder({ orderId, to: "preparing", expectedVersion: view.version }, owner),
      ),
    ).toBe("orders.test_order");
    const real = await placedOrder({ mollie: true });
    expect((await getOrderForStaff({ orderId: real.orderId }, owner)).testOrder).toBe(false);
  });
});
