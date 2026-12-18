import { z } from "zod";

/** Audit actions recorded by the messaging commands (`<domain>.<noun>.<verb>`). */
export const MESSAGING_AUDIT = {
  templateSave: "messaging.template.save",
  templateArchive: "messaging.template.archive",
  campaignCreate: "messaging.campaign.create",
  campaignCancel: "messaging.campaign.cancel",
  imageUpload: "messaging.image.upload",
  imageArchive: "messaging.image.archive",
} as const;

// identifiers, counts and flags only: never a subject, a text or an address (D-028)
const templateSave = z.object({
  category: z.string(),
  enabled: z.boolean(),
  created: z.boolean(),
  /** Names of the changed fields, comma-separated ("" when nothing changed). */
  changed: z.string(),
  rev: z.number().int(),
});
const templateArchive = z.object({ category: z.string() });
const campaignCreate = z.object({
  templateId: z.string(),
  category: z.string(),
  audience: z.string(),
  recipients: z.number().int(),
  unknownAddresses: z.number().int(),
  scheduled: z.boolean(),
});
const campaignCancel = z.object({ stopped: z.number().int() });
const imageUpload = z.object({
  contentType: z.string(),
  byteSize: z.number().int(),
  width: z.number().int(),
  height: z.number().int(),
  sha256: z.string(),
});
const imageArchive = z.object({});

/** The signature of `registerAuditAction` from `@igs/module-audit`. */
export type RegisterAuditAction = (action: string, data: z.ZodObject<z.ZodRawShape>) => void;

/** Registers the messaging audit actions; each composition root calls it once, before `configureKernel`. */
export function registerAuditActions(register: RegisterAuditAction): void {
  register(MESSAGING_AUDIT.templateSave, templateSave);
  register(MESSAGING_AUDIT.templateArchive, templateArchive);
  register(MESSAGING_AUDIT.campaignCreate, campaignCreate);
  register(MESSAGING_AUDIT.campaignCancel, campaignCancel);
  register(MESSAGING_AUDIT.imageUpload, imageUpload);
  register(MESSAGING_AUDIT.imageArchive, imageArchive);
}
