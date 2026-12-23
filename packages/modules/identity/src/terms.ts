import { type Ctx, command, notFound, query } from "@igs/kernel";
import { PERMISSIONS } from "@igs/rbac";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";

import { IDENTITY_AUDIT } from "./audit";
import { USER_LOCALES, type UserLocale, termsAcceptances, users } from "./schema";

/**
 * The proof that a customer accepted the terms and conditions (igs-pharma#305). Written once per
 * account: by the password sign-up (`recordTermsAcceptance`, as `system_auth`), or by the customer on
 * the "Accept the terms" page (`acceptOwnTerms`): app-auth sign-ups and accounts made before this
 * existed. Asking again when the terms change is a later feature; the table can hold more rows.
 *
 * `termsVersion` is an input because identity may not read the pharmacy module: the composition root
 * looks up the published version and passes it. It must never come from a browser.
 */

export interface TermsAcceptance {
  /** `null`: only the built-in draft existed. */
  readonly termsVersion: number | null;
  readonly locale: UserLocale;
  readonly acceptedAt: Date;
}

const acceptance = {
  termsVersion: z.number().int().min(1).nullable(),
  locale: z.enum(USER_LOCALES),
};

/** Adds the row unless the customer has one. The lock on the user row serialises a double click. */
async function acceptOnce(
  ctx: Ctx,
  userId: string,
  input: { readonly termsVersion: number | null; readonly locale: UserLocale },
): Promise<void> {
  const [user] = await ctx.tx
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, userId), eq(users.kind, "customer"), eq(users.status, "active")))
    .for("update");
  if (!user) throw notFound("identity.user_not_found");
  const [existing] = await ctx.tx
    .select({ id: termsAcceptances.id })
    .from(termsAcceptances)
    .where(eq(termsAcceptances.userId, userId))
    .limit(1);
  if (!existing) {
    await ctx.tx.insert(termsAcceptances).values({
      userId,
      termsVersion: input.termsVersion,
      locale: input.locale,
      acceptedAt: ctx.now,
    });
  }
  await ctx.audit.record({
    action: IDENTITY_AUDIT.termsAccepted,
    entityType: "user",
    entityId: userId,
    data: {
      userId,
      termsVersion: input.termsVersion,
      locale: input.locale,
      repeated: Boolean(existing),
    },
  });
}

/** The password sign-up's acceptance, run by the storefront's auth hook. */
export const recordTermsAcceptance = command({
  name: "identity.terms.record",
  input: z.object({ userId: z.uuid(), ...acceptance }),
  permission: PERMISSIONS.identity.customersProvision,
  async handler({ input, ctx }) {
    await acceptOnce(ctx, input.userId, input);
  },
});

/** The signed-in customer accepts the terms. No user id in the input: it is always the actor's own. */
export const acceptOwnTerms = command({
  name: "identity.self.terms.accept",
  input: z.object(acceptance),
  permission: PERMISSIONS.account.selfUpdate,
  async handler({ input, ctx }) {
    await acceptOnce(ctx, ctx.actor.id, input);
  },
});

/** The signed-in customer's own acceptances, oldest first; empty: they were never asked. */
export const getOwnTermsAcceptances = query({
  name: "identity.self.terms.get",
  input: z.object({}),
  permission: PERMISSIONS.account.selfRead,
  async handler({ ctx }): Promise<readonly TermsAcceptance[]> {
    return ctx.tx
      .select({
        termsVersion: termsAcceptances.termsVersion,
        locale: termsAcceptances.locale,
        acceptedAt: termsAcceptances.acceptedAt,
      })
      .from(termsAcceptances)
      .where(eq(termsAcceptances.userId, ctx.actor.id))
      .orderBy(asc(termsAcceptances.acceptedAt));
  },
});
