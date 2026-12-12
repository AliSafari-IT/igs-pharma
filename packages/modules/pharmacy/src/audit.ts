import { PHARMACY_FIELDS } from "@igs/config";
import { z } from "zod";

/** Audit actions recorded by the pharmacy commands (`<domain>.<noun>.<verb>`). */
export const PHARMACY_AUDIT = {
  detailsSet: "pharmacy.details.set",
  legalDraftSaved: "pharmacy.legal.draft_saved",
  legalPublished: "pharmacy.legal.published",
  legalDraftDeleted: "pharmacy.legal.draft_deleted",
} as const;

const FIELD = new Set<string>(PHARMACY_FIELDS);

// which fields changed, never their values (D-028: the audit holds identifiers and flags); audit
// values are scalars, so the names are one comma-separated string ("" when nothing changed)
const detailsSet = z.object({
  changed: z
    .string()
    .refine((names) => names === "" || names.split(",").every((name) => FIELD.has(name))),
  confirmed: z.boolean(),
  previousConfirmed: z.boolean(),
  version: z.number().int(),
});

// the legal texts: the version and which languages changed, never the text
const LOCALES = new Set(["nl", "fr", "de", "en"]);
const legalDraftSaved = z.object({
  version: z.number().int(),
  rev: z.number().int(),
  changed: z
    .string()
    .refine((names) => names === "" || names.split(",").every((name) => LOCALES.has(name))),
});
const legalPublished = z.object({
  version: z.number().int(),
  previousVersion: z.number().int().nullable(),
});
const legalDraftDeleted = z.object({ version: z.number().int() });

/** The signature of `registerAuditAction` from `@igs/module-audit`. */
export type RegisterAuditAction = (action: string, data: z.ZodObject<z.ZodRawShape>) => void;

/** Registers the pharmacy audit actions; each composition root calls it once, before `configureKernel`. */
export function registerAuditActions(register: RegisterAuditAction): void {
  register(PHARMACY_AUDIT.detailsSet, detailsSet);
  register(PHARMACY_AUDIT.legalDraftSaved, legalDraftSaved);
  register(PHARMACY_AUDIT.legalPublished, legalPublished);
  register(PHARMACY_AUDIT.legalDraftDeleted, legalDraftDeleted);
}
