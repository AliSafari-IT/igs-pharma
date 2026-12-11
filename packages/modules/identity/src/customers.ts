import { type Ctx, command, conflict, notFound, query } from "@igs/kernel";
import { PERMISSIONS } from "@igs/rbac";
import { type SQL, and, count, desc, eq, ilike, inArray, max, or, sql } from "drizzle-orm";
import { z } from "zod";

import { IDENTITY_AUDIT } from "./audit";
import { requireFreshMfa } from "./commands";
import { queueMail } from "./mail";
import { type UserLocale, rateLimits, sessions, users } from "./schema";

/**
 * The back-office Customers pages (igs-pharma#279): the webshop accounts (`kind = customer`), for the
 * owner and the pharmacists (`customers.read`). Staff accounts never show here (and customers never
 * on Staff). An erased (`deleted`) customer is not listed and has no detail page: its data is gone
 * through Data requests, and that is where it is followed up.
 *
 * Personal data (GDPR): opening one customer is a COMMAND, so every view writes an audit entry (who
 * looked at whom, ids only, D-028). The actions (`customers.manage`, the owner) are suspend,
 * reactivate and "send the sign-in mail again"; there is no e-mail change and no delete here.
 */

/** The statuses a listed customer can have: an erased one is never listed. */
export const CUSTOMER_STATUSES = ["active", "suspended"] as const;
export type CustomerStatus = (typeof CUSTOMER_STATUSES)[number];

/** How long before the sign-in mail can be sent to the same customer again. */
export const CUSTOMER_SIGN_IN_MAIL_GAP_MS = 10 * 60 * 1000;

/** The longest search text (the list page trims to this too). */
export const CUSTOMER_SEARCH_MAX = 100;

/** One row of the Customers list. */
export interface CustomerListItem {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly status: CustomerStatus;
  /** When the account was made (registration, or the first code sign-in). */
  readonly registeredAt: Date;
  /**
   * The newest sign-in still on record in `identity.sessions` (Better Auth), or `null`. With
   * app-auth the sessions are in `customer_auth`: the page merges those in.
   */
  readonly lastSignInAt: Date | null;
}

export interface CustomerPage {
  readonly items: readonly CustomerListItem[];
  /** Rows matching the search and status filter. */
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

/** The detail page's account part. */
export interface CustomerDetail extends CustomerListItem {
  readonly locale: UserLocale;
  /** Whether the address was confirmed (a code sign-in confirms it). */
  readonly emailVerified: boolean;
}

/** `%` and `_` are wildcards in LIKE: a search for them means the characters themselves. */
const likePattern = (text: string) => `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/**
 * The customers, newest first, paginated in the database. `q` matches the name or the address
 * (case-insensitive, anywhere in it); `alsoIds` are customers found another way (the page looks an
 * order number up in `orders`, which identity may not read), shown whatever `q` says. Only
 * customers: an id in `alsoIds` that is a staff account is ignored.
 */
export const listCustomers = query({
  name: "identity.customer.list",
  input: z.object({
    q: z.string().trim().max(CUSTOMER_SEARCH_MAX).optional(),
    alsoIds: z.array(z.uuid()).max(20).default([]),
    status: z.enum(CUSTOMER_STATUSES).optional(),
    page: z.coerce.number().int().min(1).max(10_000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
  }),
  permission: PERMISSIONS.customers.read,
  async handler({ input, ctx }): Promise<CustomerPage> {
    const filters: SQL[] = [eq(users.kind, "customer")];
    filters.push(
      input.status ? eq(users.status, input.status) : inArray(users.status, [...CUSTOMER_STATUSES]),
    );
    if (input.q) {
      const pattern = likePattern(input.q);
      const matches = or(
        ilike(users.name, pattern),
        ilike(sql`${users.email}::text`, pattern),
        ...(input.alsoIds.length > 0 ? [inArray(users.id, input.alsoIds)] : []),
      );
      if (matches) filters.push(matches);
    }
    const where = and(...filters);
    const [counted] = await ctx.tx.select({ n: count() }).from(users).where(where);
    const rows = await ctx.tx
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        status: users.status,
        registeredAt: users.createdAt,
      })
      .from(users)
      .where(where)
      .orderBy(desc(users.createdAt), desc(users.id))
      .limit(input.pageSize)
      .offset((input.page - 1) * input.pageSize);
    const ids = rows.map((row) => row.id);
    const signIns =
      ids.length === 0
        ? []
        : await ctx.tx
            .select({ userId: sessions.userId, at: max(sessions.createdAt) })
            .from(sessions)
            .where(inArray(sessions.userId, ids))
            .groupBy(sessions.userId);
    const lastAt = new Map(signIns.map((row) => [row.userId, row.at]));
    return {
      items: rows.map((row) => ({
        ...row,
        status: row.status as CustomerStatus,
        lastSignInAt: lastAt.get(row.id) ?? null,
      })),
      total: counted?.n ?? 0,
      page: input.page,
      pageSize: input.pageSize,
    };
  },
});

const customerInput = z.object({ userId: z.uuid() });

/** The customer row (locked when `forUpdate`), or `identity.customer_not_found`: staff and erased ones too. */
async function targetCustomer(ctx: Ctx, userId: string, forUpdate = false) {
  const select = ctx.tx
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      emailVerified: users.emailVerified,
      locale: users.locale,
      kind: users.kind,
      status: users.status,
      registeredAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, userId));
  const [row] = forUpdate ? await select.for("update") : await select;
  if (!row || row.kind !== "customer" || row.status === "deleted") {
    throw notFound("identity.customer_not_found");
  }
  return row;
}

/**
 * Opens one customer (the detail page): a command, not a query, because reading a person's record is
 * audited (`identity.customer.viewed`: who looked at whom, ids only).
 */
export const viewCustomer = command({
  name: "identity.customer.view",
  input: customerInput,
  permission: PERMISSIONS.customers.read,
  async handler({ input, ctx }): Promise<CustomerDetail> {
    const row = await targetCustomer(ctx, input.userId);
    const [signIn] = await ctx.tx
      .select({ at: max(sessions.createdAt) })
      .from(sessions)
      .where(eq(sessions.userId, row.id));
    await ctx.audit.record({
      action: IDENTITY_AUDIT.customerViewed,
      entityType: "user",
      entityId: row.id,
      data: { userId: row.id },
    });
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      emailVerified: row.emailVerified,
      locale: row.locale,
      status: row.status as CustomerStatus,
      registeredAt: row.registeredAt,
      lastSignInAt: signIn?.at ?? null,
    };
  },
});

/** What a customer action returns, so it can carry an idempotency key (a retry replays it). */
const done = z.object({ ok: z.literal(true) });

async function setCustomerStatus(
  ctx: Ctx,
  userId: string,
  from: CustomerStatus,
  to: CustomerStatus,
  action: string,
): Promise<void> {
  const row = await targetCustomer(ctx, userId, true);
  if (row.status !== from) throw conflict("identity.invalid_status_transition");
  // after the checks that need no proof: a refused attempt changes nothing (see `requireFreshMfa`)
  requireFreshMfa(ctx);
  await ctx.tx.update(users).set({ status: to, updatedAt: ctx.now }).where(eq(users.id, userId));
  // Better Auth sessions end now; `loadActor` refuses a suspended customer on every request anyway
  // (app-auth sessions too), and the page disables the app-auth account after the commit
  if (to === "suspended") await ctx.tx.delete(sessions).where(eq(sessions.userId, userId));
  await ctx.audit.record({ action, entityType: "user", entityId: userId, data: { userId } });
}

/**
 * Suspends a customer's webshop account (`customers.manage`): they are signed out and can't sign in
 * or order until reactivated. Their orders, consents and data requests stay. Needs the acting
 * person's passkey check from the last 10 minutes, like the Staff page's suspend.
 */
export const suspendCustomer = command({
  name: "identity.customer.suspend",
  input: customerInput,
  output: done,
  permission: PERMISSIONS.customers.manage,
  async handler({ input, ctx }) {
    await setCustomerStatus(ctx, input.userId, "active", "suspended", IDENTITY_AUDIT.userSuspended);
    return { ok: true as const };
  },
});

/** Reactivates a suspended customer (`customers.manage`, fresh passkey check). */
export const reactivateCustomer = command({
  name: "identity.customer.reactivate",
  input: customerInput,
  output: done,
  permission: PERMISSIONS.customers.manage,
  async handler({ input, ctx }) {
    await setCustomerStatus(
      ctx,
      input.userId,
      "suspended",
      "active",
      IDENTITY_AUDIT.userReactivated,
    );
    return { ok: true as const };
  },
});

/**
 * Sends an active customer the webshop's sign-in link again (`customer_sign_in`, in their language),
 * when they lost the confirmation mail or forgot how to sign in. The link only opens the sign-in
 * page: the person still proves the address themselves with a code. Once per
 * {@link CUSTOMER_SIGN_IN_MAIL_GAP_MS} per customer, so the button can't be used to flood an inbox.
 */
export const sendCustomerSignInMail = command({
  name: "identity.customer.send_sign_in",
  input: customerInput.extend({
    /** The storefront's sign-in page in the customer's language (the page builds it from STOREFRONT_URL). */
    link: z.url().max(2048),
  }),
  output: done,
  permission: PERMISSIONS.customers.manage,
  async handler({ input, ctx }) {
    const row = await targetCustomer(ctx, input.userId, true);
    if (row.status !== "active") throw conflict("identity.customer_not_active");
    // the row lock above serialises two clicks; the gap is kept in the shared limiter table
    const key = `igs:customer-sign-in:${row.id}`;
    const nowMs = ctx.now.getTime();
    const [last] = await ctx.tx
      .select({ at: rateLimits.lastRequest })
      .from(rateLimits)
      .where(eq(rateLimits.key, key));
    if (last && nowMs - last.at < CUSTOMER_SIGN_IN_MAIL_GAP_MS) {
      throw conflict("identity.customer_mail_sent_recently");
    }
    await ctx.tx
      .insert(rateLimits)
      .values({ key, count: 1, lastRequest: nowMs })
      .onConflictDoUpdate({
        target: rateLimits.key,
        set: { count: sql`${rateLimits.count} + 1`, lastRequest: nowMs },
      });
    // audited by `queueMail` (`identity.mail.requested`, the user id and the template)
    await queueMail(ctx, { userId: row.id, template: "customer_sign_in", url: input.link });
    return { ok: true as const };
  },
});
