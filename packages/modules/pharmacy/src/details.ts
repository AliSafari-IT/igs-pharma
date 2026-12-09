import {
  PHARMACY_FIELDS,
  PHARMACY_IDENTITY,
  PHARMACY_LOCALES,
  type PharmacyField,
  type PharmacyIdentity,
  WEEKDAYS,
  type Weekday,
  validatePharmacyDetails,
} from "@igs/config";
import { type Tx, command, conflict, query, validationFailed } from "@igs/kernel";
import { requireFreshMfa } from "@igs/module-identity";
import { PERMISSIONS } from "@igs/rbac";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";

import { PHARMACY_AUDIT } from "./audit";
import { pharmacyDetails } from "./schema";

/**
 * The pharmacy's public details (igs-pharma#259). One row; with no row the stand-ins in code apply and
 * callers are told so (`isDefault`).
 */

/** The details in force, and where they come from. */
export interface PharmacyDetails {
  readonly identity: PharmacyIdentity;
  /** `true` while the owner never saved: the code's stand-ins are shown. */
  readonly isDefault: boolean;
  readonly version: number;
  readonly updatedAt: Date | null;
}

type Executor = Pick<Tx, "select">;

/**
 * Reads the details. PUBLIC data (a pharmacy site must show it), so the storefront, the app API and
 * the launch check read it without an actor; the back-office's form reads it through the query below.
 */
export async function loadPharmacyDetails(db: Executor): Promise<PharmacyDetails> {
  const [row] = await db
    .select()
    .from(pharmacyDetails)
    .where(eq(pharmacyDetails.key, "pharmacy"))
    .limit(1);
  if (!row) return { identity: PHARMACY_IDENTITY, isDefault: true, version: 0, updatedAt: null };
  return {
    identity: {
      isPlaceholder: !row.confirmed,
      name: row.name,
      legalName: row.legalName,
      address: {
        street: row.street,
        postalCode: row.postalCode,
        city: row.city,
        country: "Belgium",
      },
      phone: row.phone,
      email: row.email,
      pharmacistTitular: row.pharmacistTitular,
      authorisationNumber: row.authorisationNumber,
      vatNumber: row.vatNumber,
      openingWeek: row.openingWeek ?? null,
      openingNote: {
        nl: row.openingNoteNl,
        fr: row.openingNoteFr,
        de: row.openingNoteDe,
        en: row.openingNoteEn,
      },
    },
    isDefault: false,
    version: row.version,
    updatedAt: row.updatedAt,
  };
}

/**
 * The details as the shop shows them (public: every visitor may read them, and they hold nothing
 * personal or secret). The storefront, the app API and the launch checklist read them here.
 */
export const getPublicPharmacyIdentity = query({
  name: "pharmacy.details.public",
  input: z.object({}),
  permission: "public",
  async handler({ ctx }): Promise<PharmacyIdentity> {
    return (await loadPharmacyDetails(ctx.tx)).identity;
  },
});

/** The details for the back-office form (`storefront.pharmacy_details.manage`, the owner). */
export const getPharmacyDetails = query({
  name: "pharmacy.details.get",
  input: z.object({}),
  permission: PERMISSIONS.storefront.pharmacyDetailsManage,
  async handler({ ctx }): Promise<PharmacyDetails> {
    return loadPharmacyDetails(ctx.tx);
  },
});

const text = z.string().max(1000);

/** Each field's value in an identity, by the names the form and the audit use. */
function fieldValues(identity: PharmacyIdentity): Record<PharmacyField, string> {
  return {
    name: identity.name,
    legalName: identity.legalName,
    street: identity.address.street,
    postalCode: identity.address.postalCode,
    city: identity.address.city,
    phone: identity.phone,
    email: identity.email,
    pharmacistTitular: identity.pharmacistTitular,
    authorisationNumber: identity.authorisationNumber,
    vatNumber: identity.vatNumber,
    // the whole week as one field, and each day: the audit names the days that changed
    openingWeek: identity.openingWeek ? "set" : "",
    ...(Object.fromEntries(
      WEEKDAYS.map((day) => [
        `openingWeek.${day}`,
        JSON.stringify(identity.openingWeek?.[day] ?? []),
      ]),
    ) as Record<`openingWeek.${Weekday}`, string>),
    ...(Object.fromEntries(
      PHARMACY_LOCALES.map((locale) => [`openingNote.${locale}`, identity.openingNote[locale]]),
    ) as Record<`openingNote.${(typeof PHARMACY_LOCALES)[number]}`, string>),
  };
}

/**
 * Saves the pharmacy's details (the owner), from now on: the shop shows them within a minute.
 * `confirmed: true` is the owner's statement that every value is real and final; it needs every field
 * real and in format, and it removes the placeholder note and passes the launch check's
 * "pharmacy details". Needs a fresh passkey check (`identity.fresh_mfa_required`) and is audited with
 * the names of the changed fields only. Errors: `pharmacy.details_invalid` (one issue per field, the
 * codes of `validatePharmacyDetails`), `pharmacy.details_stale` (409: someone saved in between).
 * The proof check runs AFTER the validation, so a refused attempt changes nothing.
 */
export const setPharmacyDetails = command({
  name: "pharmacy.details.set",
  input: z.object({
    name: text,
    legalName: text,
    street: text,
    postalCode: text,
    city: text,
    phone: text,
    email: text,
    pharmacistTitular: text,
    authorisationNumber: text,
    vatNumber: text,
    openingWeek: z.object(
      Object.fromEntries(
        WEEKDAYS.map((day) => [
          day,
          z.array(z.object({ open: z.string().max(10), close: z.string().max(10) })).max(10),
        ]),
      ) as Record<Weekday, z.ZodArray<z.ZodObject<{ open: z.ZodString; close: z.ZodString }>>>,
    ),
    openingNote: z.object({ nl: text, fr: text, de: text, en: text }),
    confirmed: z.boolean(),
    /** The version the form was opened on (0: never saved). */
    expectedVersion: z.number().int().min(0),
  }),
  output: z.object({ version: z.number().int() }),
  permission: PERMISSIONS.storefront.pharmacyDetailsManage,
  async handler({ input, ctx }) {
    const result = validatePharmacyDetails(input);
    if (!result.ok) {
      throw validationFailed(
        "pharmacy.details_invalid",
        result.issues.map((issue) => ({ path: issue.field, code: issue.code })),
      );
    }
    requireFreshMfa(ctx);

    await ctx.tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('pharmacy.details'))`);
    const current = await loadPharmacyDetails(ctx.tx);
    if (input.expectedVersion !== current.version) {
      throw conflict("pharmacy.details_stale", { currentVersion: current.version });
    }
    const next = result.identity;
    const values = {
      name: next.name,
      legalName: next.legalName,
      street: next.address.street,
      postalCode: next.address.postalCode,
      city: next.address.city,
      phone: next.phone,
      email: next.email,
      pharmacistTitular: next.pharmacistTitular,
      authorisationNumber: next.authorisationNumber,
      vatNumber: next.vatNumber,
      openingWeek: next.openingWeek,
      openingNoteNl: next.openingNote.nl,
      openingNoteFr: next.openingNote.fr,
      openingNoteDe: next.openingNote.de,
      openingNoteEn: next.openingNote.en,
      confirmed: input.confirmed,
      updatedByType: ctx.actor.type,
      updatedById: ctx.actor.id,
      updatedAt: ctx.now,
    };
    const [saved] = await ctx.tx
      .insert(pharmacyDetails)
      .values({ key: "pharmacy", ...values })
      .onConflictDoUpdate({
        target: pharmacyDetails.key,
        set: { ...values, version: sql`${pharmacyDetails.version} + 1` },
      })
      .returning({ version: pharmacyDetails.version });
    const version = saved?.version ?? 1;
    const before = fieldValues(current.identity);
    const after = fieldValues(next);
    await ctx.audit.record({
      action: PHARMACY_AUDIT.detailsSet,
      entityType: "pharmacy_details",
      entityId: "pharmacy",
      data: {
        changed: PHARMACY_FIELDS.filter((field) => before[field] !== after[field]).join(","),
        confirmed: input.confirmed,
        previousConfirmed: !current.identity.isPlaceholder,
        version,
      },
    });
    return { version };
  },
});
