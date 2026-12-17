import type { Db } from "@igs/db";
import { command, conflict, defineEvent } from "@igs/kernel";
import { PERMISSIONS } from "@igs/rbac";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import { IDENTITY_AUDIT } from "./audit";
import { USER_LOCALES, userRoles, users } from "./schema";

/**
 * A new customer account was created (igs-pharma#298): the e-mail centre's worker sends the welcome
 * mail. Published in the transaction that created the row (the outbox); the id only (D-020).
 */
export const CustomerRegistered = defineEvent(
  "identity.customer.registered",
  1,
  z.object({ userId: z.uuid() }),
);

/**
 * The link between a customer signed in with `@asafarim/app-auth` (`CUSTOMER_AUTH_MODE=app-auth`) and
 * their `identity.users` row: THE SAME id. app-auth keeps only the account's address, sessions and
 * passkeys (schema `customer_auth`); everything IGS knows about the person (kind, status, locale,
 * roles, orders, consents) stays keyed by `identity.users.id`.
 *
 * - Existing customers were copied into app-auth with their own id by the migrate entry, so a
 *   sign-in finds their row here: `existing` (or `confirmed`, the first time an address that was
 *   never confirmed under the password sign-in proves itself with a code).
 * - A new registration has an app-auth id and no row yet: the row is created as an active,
 *   confirmed `customer` holding the `customer` role (what the password sign-up made), `created`.
 * - A row of another kind (staff) with that id, or the address already held by ANOTHER row, is never
 *   taken over: `not_customer` / `identity.customer_email_taken`, and the storefront gives no session.
 *
 * Status is not touched: a suspended or deleted customer keeps that status, and `loadActor` refuses
 * them on every request. Run by the storefront's composition root as `system_auth`; the caller
 * activates a field intake after `created` and `confirmed` (an address just proven).
 */
export const linkAppAuthCustomer = command({
  name: "identity.customer.link",
  input: z.object({
    userId: z.uuid(),
    email: z.email().max(254),
    locale: z.enum(USER_LOCALES).optional(),
  }),
  output: z.object({ outcome: z.enum(["created", "confirmed", "existing", "not_customer"]) }),
  permission: PERMISSIONS.identity.customersProvision,
  audit: "none",
  async handler({ input, ctx }) {
    const [row] = await ctx.tx
      .select({ kind: users.kind, emailVerified: users.emailVerified })
      .from(users)
      .where(eq(users.id, input.userId));
    if (row) {
      if (row.kind !== "customer") return { outcome: "not_customer" as const };
      if (row.emailVerified) return { outcome: "existing" as const };
      await ctx.tx
        .update(users)
        .set({ emailVerified: true, updatedAt: ctx.now })
        .where(eq(users.id, input.userId));
      await ctx.audit.record({
        action: IDENTITY_AUDIT.customerLinked,
        entityType: "user",
        entityId: input.userId,
        data: { userId: input.userId, created: false },
      });
      return { outcome: "confirmed" as const };
    }
    // the address belongs to another row (citext: any spelling): never a second account for it
    const [holder] = await ctx.tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, input.email));
    if (holder) throw conflict("identity.customer_email_taken");
    await ctx.tx.insert(users).values({
      id: input.userId,
      name: "",
      email: input.email,
      emailVerified: true,
      kind: "customer",
      status: "active",
      ...(input.locale ? { locale: input.locale } : {}),
      createdAt: ctx.now,
      updatedAt: ctx.now,
    });
    const [held] = await ctx.tx
      .select({ id: userRoles.id })
      .from(userRoles)
      .where(
        and(
          eq(userRoles.userId, input.userId),
          eq(userRoles.roleKey, "customer"),
          isNull(userRoles.locationId),
        ),
      );
    if (!held) await ctx.tx.insert(userRoles).values({ userId: input.userId, roleKey: "customer" });
    await ctx.audit.record({
      action: IDENTITY_AUDIT.customerLinked,
      entityType: "user",
      entityId: input.userId,
      data: { userId: input.userId, created: true },
    });
    await ctx.outbox.publish(CustomerRegistered, { userId: input.userId });
    return { outcome: "created" as const };
  },
});

/**
 * What the storefront needs to know before it links (a cheap read on every app-auth request, so the
 * link command runs only for a new or unconfirmed account): the row's kind and whether its address
 * is confirmed, or `null` when there is no row for this id.
 */
export async function customerLinkState(
  db: Pick<Db, "select">,
  userId: string,
): Promise<{ readonly kind: "customer" | "staff"; readonly emailVerified: boolean } | null> {
  const [row] = await db
    .select({ kind: users.kind, emailVerified: users.emailVerified })
    .from(users)
    .where(eq(users.id, userId));
  return row ?? null;
}

/**
 * Whether `email` belongs to a STAFF row (any spelling: citext). The storefront asks it when an
 * app-auth sign-in found no identity row for its id: a staff member who signed in to the webshop with
 * their staff address gets an app-auth account of its own, which can never be linked
 * (`identity.customer_email_taken`), and is told to use the back-office instead.
 */
export async function staffHoldsEmail(db: Pick<Db, "select">, email: string): Promise<boolean> {
  const [row] = await db.select({ kind: users.kind }).from(users).where(eq(users.email, email));
  return row?.kind === "staff";
}
