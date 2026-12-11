import { type Ctx, command, conflict, notFound, query } from "@igs/kernel";
import { PERMISSIONS } from "@igs/rbac";
import { aliasedTable, and, desc, eq, gt, lt, lte, ne, or, sql } from "drizzle-orm";
import { z } from "zod";

import { IDENTITY_AUDIT } from "./audit";
import { inviteAddressToEarlyAccess } from "./early-access";
import { lockIntakeAddress } from "./field-intake-activation";
import { queueMail } from "./mail";
import {
  FIELD_INTAKE_NOTE_MAX,
  FIELD_INTAKE_WINDOW_DAYS,
  type FieldIntakeStatus,
  USER_LOCALES,
  type UserLocale,
  fieldIntakes,
  mailTokens,
  users,
} from "./schema";

/**
 * Field intake (back-office): a member of staff, at the counter or on the phone, invites someone to
 * create their webshop account. IGS never creates the account for them: the customer signs up with
 * the address and confirms it (with a code), and the intake turns `activated` in the same hook that
 * redeems early-access invitations (`activateFieldIntakes`). Before launch, staff who manage early
 * access may also open the shop for them (an early-access invitation of 30 days, fresh passkey).
 *
 * What is kept: the address and the language, and an optional short staff note; the address only
 * while the invitation is open (an unanswered one keeps it until it is cancelled or purged,
 * {@link FIELD_INTAKE_RETENTION_MS} after its window closed). Audit entries carry identifiers and flags only (D-028); the mail goes
 * through the outbox (D-019). Every staff role holds `customers.invite`.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** Send again no sooner than this after the last send: the form is no way to flood an inbox. */
export const FIELD_INTAKE_RESEND_GAP_MS = 10 * 60 * 1000;

/** How long an ended intake (and an unanswered one, after its window) is kept. */
export const FIELD_INTAKE_RETENTION_MS = 365 * DAY_MS;

/** Before launch, the shop opens for an intake with early access for this long. */
const INTAKE_EARLY_ACCESS = "30d" as const;

/** What staff see: `invited` past its window reads as `expired`. */
export type FieldIntakeState = Exclude<FieldIntakeStatus, "invited"> | "invited" | "expired";

/** When an invitation sent at `invitedAt` reads as expired. */
export const fieldIntakeExpiresAt = (invitedAt: Date): Date =>
  new Date(invitedAt.getTime() + FIELD_INTAKE_WINDOW_DAYS * DAY_MS);

/** The state of one intake at `now`. Pure, so the list and the page agree. */
export function fieldIntakeState(
  row: { readonly status: FieldIntakeStatus; readonly invitedAt: Date },
  now: Date,
): FieldIntakeState {
  if (row.status !== "invited") return row.status;
  return fieldIntakeExpiresAt(row.invitedAt).getTime() <= now.getTime() ? "expired" : "invited";
}

/** Optional staff note: trimmed, at most {@link FIELD_INTAKE_NOTE_MAX} characters, empty = none. */
const note = z
  .string()
  .trim()
  .max(FIELD_INTAKE_NOTE_MAX)
  .optional()
  .transform((value) => (value ? value : null));

const link = z.string().url().max(2048).optional();

const intakeOutput = z.object({
  intakeId: z.uuid(),
  outcome: z.enum(["invited", "renewed", "existing"]),
  /** Early access asked for AND the shop is open for them now (a confirmed, active account). */
  earlyAccessNow: z.boolean(),
});

/** The mail of an open invitation: with early access the early-access invitation, else the sign-up one. */
async function sendInvitation(
  ctx: Ctx,
  to: { readonly email: string; readonly locale: UserLocale },
  links: { readonly link?: string | undefined; readonly earlyAccessLink?: string | undefined },
  earlyAccess: { readonly expiresAt: Date | null } | null,
): Promise<void> {
  await queueMail(ctx, {
    toEmail: to.email,
    locale: to.locale,
    ...(earlyAccess
      ? {
          template: "early_access_invited",
          url: links.earlyAccessLink,
          validUntil: earlyAccess.expiresAt,
        }
      : { template: "customer_invited", url: links.link }),
  });
}

/**
 * Invites `email` to create a webshop account, in `locale`. An address nobody holds, or held by a
 * customer who has not confirmed it yet, gets the invitation mail; entering it again while it is
 * open renews it (sent again, `renewed`), but not within {@link FIELD_INTAKE_RESEND_GAP_MS} of the
 * last send. An address of a confirmed customer sends nothing and is listed as `existing` (with
 * `earlyAccess`, that customer gets the shop now and the approval mail, as on the early-access page).
 * Early access never shortens what the person already has. A staff member's address is refused. `link` is the storefront's sign-up page in `locale`; `earlyAccessLink`
 * its early-access page.
 */
export const registerFieldIntake = command({
  name: "identity.field_intake.register",
  input: z.object({
    email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
    locale: z.enum(USER_LOCALES),
    note,
    earlyAccess: z.boolean().default(false),
    link,
    earlyAccessLink: link,
  }),
  output: intakeOutput,
  permission: PERMISSIONS.customers.invite,
  async handler({ input, ctx }) {
    // registering and activating one address never interleave (see `lockIntakeAddress`)
    await lockIntakeAddress(ctx, input.email);
    const [holder] = await ctx.tx
      .select({
        id: users.id,
        kind: users.kind,
        status: users.status,
        emailVerified: users.emailVerified,
      })
      .from(users)
      .where(eq(users.email, input.email));
    if (holder && holder.kind !== "customer") throw conflict("identity.field_intake.staff_address");

    let intakeId: string;
    let outcome: "invited" | "renewed" | "existing";
    let earlyAccessNow = false;
    // a customer who has not confirmed the address yet is tracked like an invitation: the
    // confirmation activates it, as for a new account
    if (holder?.emailVerified) {
      // before launch: the early-access half (permission, fresh passkey, grant or invitation)
      const early = input.earlyAccess
        ? await inviteAddressToEarlyAccess(ctx, input.email, INTAKE_EARLY_ACCESS, {
            keepLonger: true,
          })
        : null;
      const [row] = await ctx.tx
        .insert(fieldIntakes)
        .values({
          email: null,
          locale: input.locale,
          note: input.note,
          earlyAccess: input.earlyAccess,
          status: "existing",
          userId: holder.id,
          invitedBy: ctx.actor.id,
          invitedAt: ctx.now,
          sendCount: 0,
          endedAt: ctx.now,
        })
        .returning({ id: fieldIntakes.id });
      if (!row) throw new Error("identity.field_intake_not_stored");
      intakeId = row.id;
      outcome = "existing";
      if (early?.customerId) {
        earlyAccessNow = true;
        await queueMail(ctx, {
          userId: early.customerId,
          template: "early_access_approved",
          url: input.earlyAccessLink,
          validUntil: early.expiresAt,
        });
      } else if (early) {
        // a suspended account: the invitation opens the shop if it can use it again
        await sendInvitation(ctx, input, input, early);
      }
    } else {
      // one open invitation per address (partial unique index): a second entry renews it
      const [open] = await ctx.tx
        .select({
          id: fieldIntakes.id,
          earlyAccess: fieldIntakes.earlyAccess,
          invitedAt: fieldIntakes.invitedAt,
        })
        .from(fieldIntakes)
        .where(and(eq(fieldIntakes.status, "invited"), eq(fieldIntakes.email, input.email)))
        .for("update");
      // the same gap as "Send again": entering the address again is no way round it
      if (open && ctx.now.getTime() - open.invitedAt.getTime() < FIELD_INTAKE_RESEND_GAP_MS) {
        throw conflict("identity.field_intake.sent_recently");
      }
      const early = input.earlyAccess
        ? await inviteAddressToEarlyAccess(ctx, input.email, INTAKE_EARLY_ACCESS, {
            keepLonger: true,
          })
        : null;
      if (open) {
        await ctx.tx
          .update(fieldIntakes)
          .set({
            locale: input.locale,
            note: input.note,
            earlyAccess: open.earlyAccess || input.earlyAccess,
            invitedBy: ctx.actor.id,
            invitedAt: ctx.now,
            sendCount: sql`${fieldIntakes.sendCount} + 1`,
            updatedAt: ctx.now,
          })
          .where(eq(fieldIntakes.id, open.id));
        intakeId = open.id;
        outcome = "renewed";
      } else {
        const [row] = await ctx.tx
          .insert(fieldIntakes)
          .values({
            email: input.email,
            locale: input.locale,
            note: input.note,
            earlyAccess: input.earlyAccess,
            invitedBy: ctx.actor.id,
            invitedAt: ctx.now,
          })
          .onConflictDoNothing()
          .returning({ id: fieldIntakes.id });
        // a parallel entry of the same address won the race: staff look at the list again
        if (!row) throw conflict("identity.field_intake.state_changed");
        intakeId = row.id;
        outcome = "invited";
      }
      await sendInvitation(ctx, input, input, early);
    }
    await ctx.audit.record({
      action: IDENTITY_AUDIT.fieldIntakeRegistered,
      entityType: "field_intake",
      entityId: intakeId,
      data: { intakeId, outcome, earlyAccess: input.earlyAccess, hasNote: input.note !== null },
    });
    return { intakeId, outcome, earlyAccessNow };
  },
});

const intakeInput = z.object({ intakeId: z.uuid() });

/** The open intake `intakeId`, locked (or a refusal). */
async function lockOpenIntake(ctx: Ctx, intakeId: string) {
  const [row] = await ctx.tx
    .select({
      id: fieldIntakes.id,
      email: fieldIntakes.email,
      locale: fieldIntakes.locale,
      status: fieldIntakes.status,
      earlyAccess: fieldIntakes.earlyAccess,
      invitedAt: fieldIntakes.invitedAt,
    })
    .from(fieldIntakes)
    .where(eq(fieldIntakes.id, intakeId))
    .for("update");
  if (!row) throw notFound("identity.field_intake.not_found");
  if (row.status !== "invited" || row.email === null) {
    throw conflict("identity.field_intake.state_changed");
  }
  return { ...row, email: row.email };
}

/**
 * Sends an open (or expired) invitation again and restarts its 30 days; not within
 * {@link FIELD_INTAKE_RESEND_GAP_MS} of the last send. An intake with early access renews that too
 * when the actor manages early access (fresh passkey); otherwise the plain sign-up mail goes.
 */
export const resendFieldIntake = command({
  name: "identity.field_intake.resend",
  input: intakeInput.extend({ link, earlyAccessLink: link }),
  output: z.object({ ok: z.literal(true) }),
  permission: PERMISSIONS.customers.invite,
  async handler({ input, ctx }) {
    const row = await lockOpenIntake(ctx, input.intakeId);
    if (ctx.now.getTime() - row.invitedAt.getTime() < FIELD_INTAKE_RESEND_GAP_MS) {
      throw conflict("identity.field_intake.sent_recently");
    }
    const early =
      row.earlyAccess && ctx.can(PERMISSIONS.storefront.earlyAccessManage)
        ? await inviteAddressToEarlyAccess(ctx, row.email, INTAKE_EARLY_ACCESS, {
            keepLonger: true,
          })
        : null;
    await ctx.tx
      .update(fieldIntakes)
      .set({
        invitedAt: ctx.now,
        sendCount: sql`${fieldIntakes.sendCount} + 1`,
        updatedAt: ctx.now,
      })
      .where(eq(fieldIntakes.id, row.id));
    await sendInvitation(ctx, row, input, early);
    await ctx.audit.record({
      action: IDENTITY_AUDIT.fieldIntakeResent,
      entityType: "field_intake",
      entityId: row.id,
      data: { intakeId: row.id },
    });
    return { ok: true as const };
  },
});

/**
 * Withdraws an open invitation: the address is forgotten, an invitation mail not sent yet is dropped
 * (one already sent cannot be taken back), and a later sign-up with it is an ordinary one. An
 * early-access invitation made with it stays, with its mail: it is cancelled on the early-access page.
 */
export const cancelFieldIntake = command({
  name: "identity.field_intake.cancel",
  input: intakeInput,
  output: z.object({ ok: z.literal(true) }),
  permission: PERMISSIONS.customers.invite,
  async handler({ input, ctx }) {
    const row = await lockOpenIntake(ctx, input.intakeId);
    await ctx.tx
      .update(fieldIntakes)
      .set({ status: "cancelled", email: null, endedAt: ctx.now, updatedAt: ctx.now })
      .where(eq(fieldIntakes.id, row.id));
    // an invitation mail the worker has not sent yet is not sent (a missing token is skipped); one
    // already sent cannot be taken back
    await ctx.tx
      .delete(mailTokens)
      .where(and(eq(mailTokens.template, "customer_invited"), eq(mailTokens.toEmail, row.email)));
    await ctx.audit.record({
      action: IDENTITY_AUDIT.fieldIntakeCancelled,
      entityType: "field_intake",
      entityId: row.id,
      data: { intakeId: row.id },
    });
    return { ok: true as const };
  },
});

// ── The list ────────────────────────────────────────────────────────────────────────────────────

export interface FieldIntakeItem {
  readonly id: string;
  /** The invited address while open; the account's address once activated or existing; else null. */
  readonly email: string | null;
  readonly locale: UserLocale;
  readonly note: string | null;
  readonly earlyAccess: boolean;
  readonly state: FieldIntakeState;
  readonly invitedAt: Date;
  /** For `invited`: when it reads as expired. */
  readonly expiresAt: Date | null;
  readonly endedAt: Date | null;
  readonly sendCount: number;
  /** Who entered it (their name, else their address); null when that account is gone. */
  readonly invitedBy: string | null;
}

/** One state's count, as the list query groups it. */
interface IntakeGroup {
  readonly status: FieldIntakeStatus;
  readonly expired: boolean;
  readonly n: number;
}

export interface FieldIntakeList {
  /** The newest first, at most `limit`, only the `state` asked for (all without one). */
  readonly items: readonly FieldIntakeItem[];
  /** All intakes kept, by state (not limited). */
  readonly counts: Readonly<Record<FieldIntakeState, number>>;
  readonly total: number;
}

/** The intakes for the back-office page, the newest first. */
export const listFieldIntakes = query({
  name: "identity.field_intake.list",
  input: z.object({
    limit: z.number().int().min(1).max(500).default(100),
    /** Only this state (applied before the limit, so an old open invitation is never cut off). */
    state: z.enum(["invited", "expired", "activated", "existing", "cancelled"]).optional(),
  }),
  permission: PERMISSIONS.customers.invite,
  async handler({ input, ctx }): Promise<FieldIntakeList> {
    const inviter = aliasedTable(users, "inviter");
    const cutoff = new Date(ctx.now.getTime() - FIELD_INTAKE_WINDOW_DAYS * DAY_MS);
    const groupedCounts = sql`SELECT ${fieldIntakes.status} AS status, (${fieldIntakes.status} = 'invited' AND ${fieldIntakes.invitedAt} <= ${cutoff.toISOString()}::timestamptz) AS expired, count(*)::int AS n FROM ${fieldIntakes} GROUP BY 1, 2`;
    const stateFilter =
      input.state === "invited"
        ? and(eq(fieldIntakes.status, "invited"), gt(fieldIntakes.invitedAt, cutoff))
        : input.state === "expired"
          ? and(eq(fieldIntakes.status, "invited"), lte(fieldIntakes.invitedAt, cutoff))
          : input.state
            ? eq(fieldIntakes.status, input.state)
            : undefined;
    const rows = await ctx.tx
      .select({
        id: fieldIntakes.id,
        email: sql<string | null>`coalesce(${fieldIntakes.email}, ${users.email})`,
        locale: fieldIntakes.locale,
        note: fieldIntakes.note,
        earlyAccess: fieldIntakes.earlyAccess,
        status: fieldIntakes.status,
        invitedAt: fieldIntakes.invitedAt,
        endedAt: fieldIntakes.endedAt,
        sendCount: fieldIntakes.sendCount,
        inviterName: inviter.name,
        inviterEmail: inviter.email,
        // the counts in the same statement, so the rows and the counts are one snapshot
        groups: sql<
          readonly IntakeGroup[]
        >`(SELECT coalesce(json_agg(g), '[]'::json) FROM (${groupedCounts}) g)`,
      })
      .from(fieldIntakes)
      .leftJoin(users, eq(users.id, fieldIntakes.userId))
      .leftJoin(inviter, eq(inviter.id, fieldIntakes.invitedBy))
      .where(stateFilter)
      .orderBy(desc(fieldIntakes.invitedAt), desc(fieldIntakes.id))
      .limit(input.limit);
    // an empty page has no rows to disagree with: then the counts are read on their own
    const grouped: readonly IntakeGroup[] =
      rows[0]?.groups ??
      ((await ctx.tx.execute(groupedCounts)) as unknown as readonly IntakeGroup[]);
    const counts: Record<FieldIntakeState, number> = {
      invited: 0,
      expired: 0,
      activated: 0,
      existing: 0,
      cancelled: 0,
    };
    for (const group of grouped) {
      counts[group.expired ? "expired" : group.status] += Number(group.n);
    }
    return {
      items: rows.map(({ inviterName, inviterEmail, status, groups: _groups, ...row }) => {
        const state = fieldIntakeState({ status, invitedAt: row.invitedAt }, ctx.now);
        return {
          ...row,
          state,
          expiresAt: status === "invited" ? fieldIntakeExpiresAt(row.invitedAt) : null,
          invitedBy: inviterName || inviterEmail || null,
        };
      }),
      counts,
      total: Object.values(counts).reduce((sum, n) => sum + n, 0),
    };
  },
});

// ── Retention (GDPR) ────────────────────────────────────────────────────────────────────────────

/**
 * Deletes the intakes that ended more than {@link FIELD_INTAKE_RETENTION_MS} ago, and the unanswered
 * invitations (an address of someone with no account) that long after their window closed. Run by
 * the worker's daily early-access purge, in the caller's transaction; returns how many rows went.
 */
export async function purgeEndedFieldIntakes(tx: Ctx["tx"], now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - FIELD_INTAKE_RETENTION_MS);
  const deleted = await tx
    .delete(fieldIntakes)
    .where(
      or(
        and(ne(fieldIntakes.status, "invited"), lt(fieldIntakes.endedAt, cutoff)),
        and(
          eq(fieldIntakes.status, "invited"),
          lt(
            fieldIntakes.invitedAt,
            new Date(cutoff.getTime() - FIELD_INTAKE_WINDOW_DAYS * DAY_MS),
          ),
        ),
      ),
    )
    .returning({ id: fieldIntakes.id });
  return deleted.length;
}
