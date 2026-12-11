import { type Ctx, command, defineEvent, notFound } from "@igs/kernel";
import { PERMISSIONS } from "@igs/rbac";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { IDENTITY_AUDIT } from "./audit";
import {
  MAIL_TEMPLATES,
  type MailTemplate,
  USER_LOCALES,
  type UserLocale,
  mailTokens,
  users,
} from "./schema";

/**
 * A mail the identity flows want sent (igs-pharma#114, D-044, D-019: no e-mail from a request).
 * Identifiers only (D-020): the user, the template, and `tokenRef`, the id of the `mail_tokens` row
 * that holds the link. The link (a verification or reset token) is in no payload; the worker reads
 * the row, sends the mail and deletes it. An invitation (igs-pharma#211) goes to an address with no
 * user: it has no `userId`, and its address is in the row, never in the event.
 */
export const MailRequested = defineEvent(
  "identity.mail.requested",
  1,
  z.object({
    userId: z.uuid().optional(),
    template: z.enum(MAIL_TEMPLATES),
    tokenRef: z.uuid(),
  }),
);

/** How long a mail may wait for the worker before it is dropped unsent. */
const DAY_MS = 24 * 60 * 60 * 1000;
const MAIL_TTL_MS: Record<MailTemplate, number> = {
  verify_email: DAY_MS,
  reset_password: 60 * 60 * 1000,
  account_exists: DAY_MS,
  early_access_received: DAY_MS,
  early_access_approved: DAY_MS,
  early_access_rejected: DAY_MS,
  early_access_revoked: DAY_MS,
  early_access_staff_notice: DAY_MS,
  early_access_invited: DAY_MS,
  // the code itself works 10 minutes: a code mail that waited longer is useless
  sign_in_code: 10 * 60 * 1000,
  register_code: 10 * 60 * 1000,
  staff_enrol_code: 10 * 60 * 1000,
  customer_invited: DAY_MS,
  customer_sign_in: DAY_MS,
};

/** Who a mail goes to: a user, or (an invitation) an address in a language. */
export type MailRecipient =
  | { readonly userId: string; readonly toEmail?: undefined; readonly locale?: undefined }
  | { readonly userId?: undefined; readonly toEmail: string; readonly locale: UserLocale };

/**
 * Stores one mail for the worker and publishes {@link MailRequested}, inside the caller's transaction
 * (the outbox): `requestMail` and the early-access commands (igs-pharma#199) share it. The caller has
 * checked that the user exists.
 */
export async function queueMail(
  ctx: Ctx,
  mail: MailRecipient & {
    readonly template: MailTemplate;
    readonly url?: string | undefined;
    readonly validUntil?: Date | null | undefined;
    /** The 6-digit code of a sign-in code mail. */
    readonly code?: string | undefined;
  },
): Promise<string> {
  const [row] = await ctx.tx
    .insert(mailTokens)
    .values({
      userId: mail.userId ?? null,
      toEmail: mail.toEmail ?? null,
      locale: mail.locale ?? null,
      template: mail.template,
      url: mail.url ?? null,
      code: mail.code ?? null,
      validUntil: mail.validUntil ?? null,
      expiresAt: new Date(ctx.now.getTime() + MAIL_TTL_MS[mail.template]),
    })
    .returning({ id: mailTokens.id });
  if (!row) throw new Error("identity.mail_token_not_stored");
  // an invitation's address is in no audit entry and no event: the mail row is the reference
  await ctx.audit.record({
    action: IDENTITY_AUDIT.mailRequested,
    ...(mail.userId
      ? { entityType: "user", entityId: mail.userId }
      : { entityType: "mail", entityId: row.id }),
    data: { ...(mail.userId ? { userId: mail.userId } : {}), template: mail.template },
  });
  await ctx.outbox.publish(MailRequested, {
    ...(mail.userId ? { userId: mail.userId } : {}),
    template: mail.template,
    tokenRef: row.id,
  });
  return row.id;
}

/**
 * Better Auth's mail callbacks call this and nothing else: it stores the link and publishes
 * {@link MailRequested} in ONE transaction (the outbox), so a mail is requested exactly when the
 * request that needed it commits. Run by the app's composition root as a `system_auth` actor, so
 * `@igs/auth` never depends on the kernel (the same inversion as `onSecurityEvent`).
 */
export const requestMail = command({
  name: "identity.mail.request",
  input: z.object({
    userId: z.uuid(),
    template: z.enum(MAIL_TEMPLATES),
    /** The link to send; absent for templates without one (`account_exists`). */
    url: z.string().url().max(2048).optional(),
  }),
  permission: PERMISSIONS.identity.mailRequest,
  async handler({ input, ctx }) {
    const [user] = await ctx.tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, input.userId));
    if (!user) throw notFound("identity.user_not_found");
    const tokenRef = await queueMail(ctx, input);
    return { tokenRef };
  },
});

/**
 * The customer sign-in code mail (`CUSTOMER_AUTH_MODE=app-auth`): `@asafarim/app-auth`'s mailer calls
 * this (through the storefront's composition root, as `system_auth`) instead of talking to a mail
 * server, so the code leaves through the outbox like every other mail (D-019). It goes to an ADDRESS:
 * a registration has no user yet, and app-auth decides who gets a code (an unknown address on sign-in
 * gets none). The code is stored in the mail row only (deleted once sent); the event and the audit
 * entry carry the row id and the template, never the address or the code.
 */
export const requestSignInCode = command({
  name: "identity.mail.sign_in_code",
  input: z.object({
    toEmail: z.email().max(254),
    locale: z.enum(USER_LOCALES),
    // `staff_enrol`: the back-office's enrolment code (STAFF_AUTH_MODE=app-auth, #254)
    kind: z.enum(["signin", "register", "staff_enrol"]),
    code: z.string().regex(/^[0-9]{6}$/),
  }),
  permission: PERMISSIONS.identity.mailRequest,
  async handler({ input, ctx }) {
    const tokenRef = await queueMail(ctx, {
      toEmail: input.toEmail,
      locale: input.locale,
      template:
        input.kind === "register"
          ? "register_code"
          : input.kind === "staff_enrol"
            ? "staff_enrol_code"
            : "sign_in_code",
      code: input.code,
    });
    return { tokenRef };
  },
});
