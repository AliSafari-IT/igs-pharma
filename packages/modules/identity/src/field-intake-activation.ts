import type { Ctx } from "@igs/kernel";
import { and, eq } from "drizzle-orm";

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
