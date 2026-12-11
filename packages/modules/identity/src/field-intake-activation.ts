import type { Ctx } from "@igs/kernel";
import { and, eq, sql } from "drizzle-orm";

import { IDENTITY_AUDIT } from "./audit";
import { fieldIntakes } from "./schema";

/**
 * Field intake: a customer just confirmed `email` (the sign-up, or the first confirmation under
 * app-auth), so the open invitation to that address is answered. The row now points at the account
 * and forgets the address (minimisation). Run inside the redeeming hook's transaction
 * (`redeemEarlyAccessInvitation`, `system_auth`), so it needs no permission of its own. Kept apart from
 * `field-intake.ts` so `early-access.ts` can call it without an import cycle.
 */
export async function activateFieldIntakes(
  ctx: Ctx,
  userId: string,
  email: string,
): Promise<number> {
  await lockIntakeAddress(ctx, email);
  const activated = await ctx.tx
    .update(fieldIntakes)
    .set({ status: "activated", userId, email: null, endedAt: ctx.now, updatedAt: ctx.now })
    .where(and(eq(fieldIntakes.status, "invited"), eq(fieldIntakes.email, email)))
    .returning({ id: fieldIntakes.id });
  for (const row of activated) {
    await ctx.audit.record({
      action: IDENTITY_AUDIT.fieldIntakeActivated,
      entityType: "field_intake",
      entityId: row.id,
      data: { intakeId: row.id, userId },
    });
  }
  return activated.length;
}

/**
 * Serialises everything that decides about one address's intake (registering it, and activating it
 * when a customer confirms the address) until the transaction ends: whichever runs second sees what
 * the first committed. Without it, a confirmation between the registration's account lookup and its
 * insert would leave an `invited` row for an account that is already confirmed.
 */
export async function lockIntakeAddress(ctx: Pick<Ctx, "tx">, email: string): Promise<void> {
  await ctx.tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtextextended(${`igs:field-intake:${email.toLowerCase()}`}, 0))`,
  );
}
