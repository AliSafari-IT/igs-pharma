"use server";

import { LEGAL_LOCALES, type LegalBodies, type LegalLocale, isLegalDocument } from "@igs/config";
import { isDomainError } from "@igs/kernel";
import { deleteLegalDraft, publishLegalDraft, saveLegalDraft } from "@igs/module-pharmacy";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requestOrigin, requireStaffActor } from "../../../server/actor";
import { ensureKernelConfigured } from "../../../server/kernel";

/** The "Legal texts" editor (one form, three buttons: save, publish, delete the draft). */
export interface LegalEditorState {
  readonly error?: string;
  /** One issue code per language that was refused. */
  readonly fields?: Partial<Record<LegalLocale, string>>;
  readonly done?: "saved" | "published" | "deleted";
  readonly version?: number;
  /** The draft's `rev` after a save, for the next save. */
  readonly rev?: number;
}

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

const int = (value: string): number => (/^\d{1,9}$/.test(value) ? Number(value) : -1);

/**
 * Saves, publishes or deletes the document's draft (the `intent` button). Each command checks again
 * (permission: the owner; the text; the draft's `rev`; publishing: a passkey check from the last
 * 10 minutes, `identity.fresh_mfa_required`, which the editor answers by asking for the passkey and
 * submitting the SAME form again). Publishing saves the text first, so what is published is exactly
 * what is on screen. The `submissionId` is the kernel's idempotency key: a retry runs once.
 */
export async function submitLegalEditor(
  _previous: LegalEditorState,
  form: FormData,
): Promise<LegalEditorState> {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const document = text(form, "document");
  if (!isLegalDocument(document)) return { error: "kernel.validation_failed" };
  const intent = text(form, "intent");
  const submissionId = text(form, "submissionId");
  const origin = await requestOrigin();
  let rev = int(text(form, "rev"));
  const bodies = Object.fromEntries(
    LEGAL_LOCALES.map((locale) => [locale, text(form, `body.${locale}`).replace(/\r\n?/g, "\n")]),
  ) as LegalBodies;

  let finished: { done: "published" | "deleted"; version: number };
  try {
    if (intent === "delete") {
      const { version } = await deleteLegalDraft({ document, expectedRev: rev }, actor, {
        origin,
        idempotencyKey: `${submissionId}:delete`,
      });
      finished = { done: "deleted", version };
    } else {
      const saved = await saveLegalDraft(
        { document, bodies, changeNote: text(form, "changeNote"), expectedRev: rev },
        actor,
        { origin, idempotencyKey: `${submissionId}:save` },
      );
      rev = saved.rev;
      if (intent !== "publish") {
        revalidatePath("/settings/legal");
        return { done: "saved", version: saved.version, rev };
      }
      const { version } = await publishLegalDraft({ document, expectedRev: rev }, actor, {
        origin,
        idempotencyKey: `${submissionId}:publish`,
      });
      finished = { done: "published", version };
    }
  } catch (error) {
    if (!isDomainError(error)) throw error;
    const fields = Object.fromEntries(
      (error.fields ?? []).map((issue) => [issue.path, issue.code]),
    ) as Partial<Record<LegalLocale, string>>;
    // the save before a refused publish did happen: carry its rev so the next try matches
    return { error: error.code, fields, ...(rev >= 1 ? { rev } : {}) };
  }
  // published or deleted: back to the document's page, which says so (outside the try: redirect throws)
  revalidatePath("/settings/legal");
  redirect(`/settings/legal/${document}?done=${finished.done}&version=${finished.version}`);
}
