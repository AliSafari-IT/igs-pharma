import { type Ctx, command, conflict, notFound, query } from "@igs/kernel";
import { PERMISSIONS } from "@igs/rbac";
import { and, asc, count, desc, eq, ne } from "drizzle-orm";
import { z } from "zod";

import { IDENTITY_AUDIT } from "./audit";
import {
  ADDRESS_LIMITS,
  ADDRESS_MAX,
  ADDRESS_POSTAL_CODE_PATTERN,
  type GeocodeStatus,
  PHONE_PATTERN,
  customerAddresses,
  customerProfiles,
  users,
} from "./schema";

/**
 * A customer's own details beyond name and language: phone, optional date of birth and saved
 * addresses (account-details work). Like `./self.ts`, every command acts on `ctx.actor.id` and takes
 * no user id, so one customer never reaches another's rows; an address id from the form only ever
 * matches the actor's own addresses. Audit events carry ids and flags, never the values (D-028).
 */

/** How long "Later" hides the complete-your-details banner. */
export const DETAILS_BANNER_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

/** A phone number with its usual separators removed: `+32 470 12.34/56` → `+32470123456`. */
export const normalisePhone = (value: string): string => value.replace(/[\s.\-/()]/g, "");

export const phoneValid = (value: string): boolean => PHONE_PATTERN.test(normalisePhone(value));

export type BirthDateProblem = "birthDateInvalid" | "birthDateFuture" | "birthDateTooOld";

/** `YYYY-MM-DD`, a real day, not after `today` and not before 1900. `null` when fine. */
export function birthDateProblem(value: string, today: Date): BirthDateProblem | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return "birthDateInvalid";
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const day = new Date(Date.UTC(y, m - 1, d));
  if (day.getUTCFullYear() !== y || day.getUTCMonth() !== m - 1 || day.getUTCDate() !== d) {
    return "birthDateInvalid";
  }
  if (value > today.toISOString().slice(0, 10)) return "birthDateFuture";
  if (y < 1900) return "birthDateTooOld";
  return null;
}

export const ADDRESS_FIELDS = [
  "label",
  "street",
  "houseNumber",
  "box",
  "postalCode",
  "city",
] as const;
export type AddressField = (typeof ADDRESS_FIELDS)[number];
export type AddressProblem =
  | "streetRequired"
  | "streetTooLong"
  | "houseNumberRequired"
  | "houseNumberTooLong"
  | "boxTooLong"
  | "postalCodeInvalid"
  | "cityRequired"
  | "cityTooLong"
  | "labelTooLong";

export interface AddressInput {
  readonly label: string;
  readonly street: string;
  readonly houseNumber: string;
  readonly box: string;
  readonly postalCode: string;
  readonly city: string;
}

/** Problems of an address as typed, by field (message keys). Empty when it can be saved. */
export function addressProblems(
  input: AddressInput,
): Partial<Record<AddressField, AddressProblem>> {
  const problems: Partial<Record<AddressField, AddressProblem>> = {};
  const street = input.street.trim();
  const number = input.houseNumber.trim();
  const city = input.city.trim();
  if (street === "") problems.street = "streetRequired";
  else if (street.length > ADDRESS_LIMITS.street) problems.street = "streetTooLong";
  if (number === "") problems.houseNumber = "houseNumberRequired";
  else if (number.length > ADDRESS_LIMITS.number) problems.houseNumber = "houseNumberTooLong";
  if (input.box.trim().length > ADDRESS_LIMITS.box) problems.box = "boxTooLong";
  if (!ADDRESS_POSTAL_CODE_PATTERN.test(input.postalCode.trim())) {
    problems.postalCode = "postalCodeInvalid";
  }
  if (city === "") problems.city = "cityRequired";
  else if (city.length > ADDRESS_LIMITS.city) problems.city = "cityTooLong";
  if (input.label.trim().length > ADDRESS_LIMITS.label) problems.label = "labelTooLong";
  return problems;
}

/** One line, as on a parcel: `Bosniëstraat 104 bus 2`. */
export const streetLine = (address: {
  readonly street: string;
  readonly houseNumber: string;
  readonly box: string | null;
}): string => `${address.street} ${address.houseNumber}${address.box ? ` bus ${address.box}` : ""}`;

export interface OwnAddress {
  readonly id: string;
  readonly label: string | null;
  readonly street: string;
  readonly houseNumber: string;
  readonly box: string | null;
  readonly postalCode: string;
  readonly city: string;
  readonly country: string;
  readonly isPrimary: boolean;
  readonly latitude: number | null;
  readonly longitude: number | null;
  readonly geocodeStatus: GeocodeStatus;
}

export interface OwnDetails {
  readonly phone: string | null;
  readonly birthDate: string | null;
  readonly bannerSnoozedUntil: Date | null;
  /** Primary first, then the newest. */
  readonly addresses: readonly OwnAddress[];
}

export type DetailsStep = "phone" | "address";

export interface DetailsCompletion {
  /** The steps that count, in the order the banner lists them. */
  readonly steps: readonly DetailsStep[];
  readonly missing: readonly DetailsStep[];
  readonly complete: boolean;
}

/**
 * What the complete-your-details banner asks for. A phone number always; a primary address only
 * while home delivery is on (pickup orders need none). The date of birth is optional: never counted.
 */
export function detailsCompletion(
  details: Pick<OwnDetails, "phone" | "addresses">,
  options: { readonly addressRequired: boolean },
): DetailsCompletion {
  const steps: DetailsStep[] = options.addressRequired ? ["phone", "address"] : ["phone"];
  const missing = steps.filter((step) =>
    step === "phone" ? !details.phone : !details.addresses.some((a) => a.isPrimary),
  );
  return { steps, missing, complete: missing.length === 0 };
}

/** Whether the banner shows now: something missing and not hidden with "Later". */
export function showDetailsBanner(
  details: OwnDetails,
  options: { readonly addressRequired: boolean; readonly now: Date },
): boolean {
  if (detailsCompletion(details, options).complete) return false;
  return !details.bannerSnoozedUntil || details.bannerSnoozedUntil <= options.now;
}

/** Locks the actor's own active `users` row: serialises one customer's address changes. */
async function lockSelf(ctx: Ctx): Promise<void> {
  const [row] = await ctx.tx
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, ctx.actor.id), eq(users.status, "active")))
    .for("update");
  if (!row) throw notFound("identity.user_not_found");
}

const ADDRESS_COLUMNS = {
  id: customerAddresses.id,
  label: customerAddresses.label,
  street: customerAddresses.street,
  houseNumber: customerAddresses.houseNumber,
  box: customerAddresses.box,
  postalCode: customerAddresses.postalCode,
  city: customerAddresses.city,
  country: customerAddresses.country,
  isPrimary: customerAddresses.isPrimary,
  latitude: customerAddresses.latitude,
  longitude: customerAddresses.longitude,
  geocodeStatus: customerAddresses.geocodeStatus,
};

export const getOwnDetails = query({
  name: "identity.self.details.get",
  input: z.object({}),
  permission: PERMISSIONS.account.selfRead,
  async handler({ ctx }): Promise<OwnDetails> {
    const [user] = await ctx.tx
      .select({
        phone: customerProfiles.phone,
        birthDate: customerProfiles.birthDate,
        bannerSnoozedUntil: customerProfiles.bannerSnoozedUntil,
      })
      .from(users)
      .leftJoin(customerProfiles, eq(customerProfiles.userId, users.id))
      .where(and(eq(users.id, ctx.actor.id), eq(users.status, "active")));
    if (!user) throw notFound("identity.user_not_found");
    const addresses = await ctx.tx
      .select(ADDRESS_COLUMNS)
      .from(customerAddresses)
      .where(eq(customerAddresses.userId, ctx.actor.id))
      .orderBy(desc(customerAddresses.isPrimary), desc(customerAddresses.createdAt));
    return {
      phone: user.phone ?? null,
      birthDate: user.birthDate ?? null,
      bannerSnoozedUntil: user.bannerSnoozedUntil ?? null,
      addresses,
    };
  },
});

/** Upserts the actor's profile row with `values`. */
async function writeProfile(
  ctx: Ctx,
  values: Partial<{ phone: string | null; birthDate: string | null; bannerSnoozedUntil: Date }>,
): Promise<void> {
  await ctx.tx
    .insert(customerProfiles)
    .values({ userId: ctx.actor.id, ...values })
    .onConflictDoUpdate({
      target: customerProfiles.userId,
      set: { ...values, updatedAt: ctx.now },
    });
}

/** Used by `identity.self.profile.update` (`./self.ts`) for its phone and date-of-birth fields. */
export const phoneField = z
  .string()
  .transform(normalisePhone)
  .pipe(z.string().regex(PHONE_PATTERN, "identity.phone_invalid"))
  .nullable();

export const birthDateField = z.iso.date().nullable();

export { writeProfile as writeOwnProfile };

/** "Later" on the banner: hidden for a week. Not audited: a display preference, no personal data. */
export const snoozeDetailsBanner = command({
  name: "identity.self.details_banner.snooze",
  input: z.object({}),
  permission: PERMISSIONS.account.selfUpdate,
  audit: "none",
  async handler({ ctx }) {
    await lockSelf(ctx);
    await writeProfile(ctx, {
      bannerSnoozedUntil: new Date(ctx.now.getTime() + DETAILS_BANNER_SNOOZE_MS),
    });
  },
});

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value));

const addressInput = z.object({
  label: optionalText(ADDRESS_LIMITS.label),
  street: z.string().trim().min(1).max(ADDRESS_LIMITS.street),
  houseNumber: z.string().trim().min(1).max(ADDRESS_LIMITS.number),
  box: optionalText(ADDRESS_LIMITS.box),
  postalCode: z.string().trim().regex(ADDRESS_POSTAL_CODE_PATTERN),
  city: z.string().trim().min(1).max(ADDRESS_LIMITS.city),
  makePrimary: z.boolean().default(false),
});

/**
 * Adds an address (no `addressId`) or changes one of the actor's own. The first address becomes the
 * primary one; `makePrimary` moves the mark. A changed location goes back to `pending` geocoding.
 */
export const saveOwnAddress = command({
  name: "identity.self.address.save",
  input: addressInput.extend({ addressId: z.uuid().optional() }),
  output: z.object({ addressId: z.uuid() }),
  permission: PERMISSIONS.account.selfUpdate,
  async handler({ input, ctx }) {
    await lockSelf(ctx);
    const own = eq(customerAddresses.userId, ctx.actor.id);
    const fields = {
      label: input.label,
      street: input.street,
      houseNumber: input.houseNumber,
      box: input.box,
      postalCode: input.postalCode,
      city: input.city,
    };
    let addressId: string;
    let created = false;
    let locationChanged = true;
    if (input.addressId) {
      const [current] = await ctx.tx
        .select(ADDRESS_COLUMNS)
        .from(customerAddresses)
        .where(and(own, eq(customerAddresses.id, input.addressId)));
      if (!current) throw notFound("identity.address_not_found");
      locationChanged =
        current.street !== input.street ||
        current.houseNumber !== input.houseNumber ||
        current.box !== input.box ||
        current.postalCode !== input.postalCode ||
        current.city !== input.city;
      await ctx.tx
        .update(customerAddresses)
        .set({
          ...fields,
          ...(locationChanged
            ? { geocodeStatus: "pending", latitude: null, longitude: null, geocodedAt: null }
            : {}),
          updatedAt: ctx.now,
        })
        .where(eq(customerAddresses.id, current.id));
      addressId = current.id;
    } else {
      const [{ n } = { n: 0 }] = await ctx.tx
        .select({ n: count() })
        .from(customerAddresses)
        .where(own);
      if (n >= ADDRESS_MAX) throw conflict("identity.address_limit");
      const [row] = await ctx.tx
        .insert(customerAddresses)
        .values({ userId: ctx.actor.id, ...fields, isPrimary: n === 0 })
        .returning({ id: customerAddresses.id });
      if (!row) throw notFound("identity.address_not_found");
      addressId = row.id;
      created = true;
    }
    if (input.makePrimary) await movePrimary(ctx, addressId);
    await ctx.audit.record({
      action: IDENTITY_AUDIT.addressSaved,
      entityType: "user",
      entityId: ctx.actor.id,
      data: { userId: ctx.actor.id, addressId, created, locationChanged },
    });
    return { addressId };
  },
});

/** Puts the primary mark on `addressId` (one of the actor's own, already checked). */
async function movePrimary(ctx: Ctx, addressId: string): Promise<void> {
  // clear first: the partial unique index allows one primary at a time
  await ctx.tx
    .update(customerAddresses)
    .set({ isPrimary: false, updatedAt: ctx.now })
    .where(
      and(
        eq(customerAddresses.userId, ctx.actor.id),
        eq(customerAddresses.isPrimary, true),
        ne(customerAddresses.id, addressId),
      ),
    );
  await ctx.tx
    .update(customerAddresses)
    .set({ isPrimary: true, updatedAt: ctx.now })
    .where(eq(customerAddresses.id, addressId));
}

export const makeOwnAddressPrimary = command({
  name: "identity.self.address.make_primary",
  input: z.object({ addressId: z.uuid() }),
  permission: PERMISSIONS.account.selfUpdate,
  async handler({ input, ctx }) {
    await lockSelf(ctx);
    const [row] = await ctx.tx
      .select({ id: customerAddresses.id })
      .from(customerAddresses)
      .where(
        and(eq(customerAddresses.userId, ctx.actor.id), eq(customerAddresses.id, input.addressId)),
      );
    if (!row) throw notFound("identity.address_not_found");
    await movePrimary(ctx, row.id);
    await ctx.audit.record({
      action: IDENTITY_AUDIT.addressPrimarySet,
      entityType: "user",
      entityId: ctx.actor.id,
      data: { userId: ctx.actor.id, addressId: row.id },
    });
  },
});

/** Deletes one of the actor's addresses; if it was the primary, the oldest other one takes over. */
export const removeOwnAddress = command({
  name: "identity.self.address.remove",
  input: z.object({ addressId: z.uuid() }),
  permission: PERMISSIONS.account.selfUpdate,
  async handler({ input, ctx }) {
    await lockSelf(ctx);
    const own = eq(customerAddresses.userId, ctx.actor.id);
    const [removed] = await ctx.tx
      .delete(customerAddresses)
      .where(and(own, eq(customerAddresses.id, input.addressId)))
      .returning({ id: customerAddresses.id, isPrimary: customerAddresses.isPrimary });
    if (!removed) throw notFound("identity.address_not_found");
    if (removed.isPrimary) {
      const [next] = await ctx.tx
        .select({ id: customerAddresses.id })
        .from(customerAddresses)
        .where(own)
        .orderBy(asc(customerAddresses.createdAt))
        .limit(1);
      if (next) await movePrimary(ctx, next.id);
    }
    await ctx.audit.record({
      action: IDENTITY_AUDIT.addressRemoved,
      entityType: "user",
      entityId: ctx.actor.id,
      data: { userId: ctx.actor.id, addressId: removed.id },
    });
  },
});
