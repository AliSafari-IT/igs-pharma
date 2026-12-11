import { z } from "zod";

/** Audit actions recorded by the promo commands (`<domain>.<noun>.<verb>`). */
export const PROMO_AUDIT = {
  mediaUpload: "promo.media.upload",
  promoSet: "promo.promo.set",
  promoBump: "promo.promo.bump",
} as const;

// identifiers, sizes and flags only; never the texts (D-028)
const mediaUpload = z.object({
  contentType: z.string(),
  byteSize: z.number().int(),
  sha256: z.string(),
});
const promoSet = z.object({
  audience: z.string(),
  enabled: z.boolean(),
  previousEnabled: z.boolean(),
  /** Names of the changed fields, comma-separated ("" when nothing changed). */
  changed: z.string(),
  rev: z.number().int(),
});
const promoBump = z.object({
  audience: z.string(),
  contentVersion: z.number().int(),
  rev: z.number().int(),
});

/** The signature of `registerAuditAction` from `@igs/module-audit`. */
export type RegisterAuditAction = (action: string, data: z.ZodObject<z.ZodRawShape>) => void;

/** Registers the promo audit actions; each composition root calls it once, before `configureKernel`. */
export function registerAuditActions(register: RegisterAuditAction): void {
  register(PROMO_AUDIT.mediaUpload, mediaUpload);
  register(PROMO_AUDIT.promoSet, promoSet);
  register(PROMO_AUDIT.promoBump, promoBump);
}
