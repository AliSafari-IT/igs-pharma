"use server";

import type { PromoTexts } from "@igs/config";
import { isDomainError } from "@igs/kernel";
import { bumpPromoVersion, setPromo } from "@igs/module-promo";
import { revalidatePath } from "next/cache";

import { requestOrigin, requireStaffActor } from "../../../server/actor";
import { ensureKernelConfigured } from "../../../server/kernel";

/** The "What's new video" form (igs-pharma#268). */
export interface PromoState {
  readonly error?: string;
  /** One issue code per field that was refused (`title.nl`, `linkUrl`, `defaultMediaId`…). */
  readonly fields?: Readonly<Record<string, string>>;
  readonly done?: "saved" | "bumped";
}

/** The form as the client sends it, in one JSON field; the command validates every value again. */
interface Payload {
  readonly enabled: boolean;
  readonly startsAt: string | null;
  readonly endsAt: string | null;
  readonly defaultMediaId: string | null;
  readonly linkUrl: string;
  readonly texts: PromoTexts;
  readonly expectedRev: number;
}

/** Saves the promo. A retry or double submit with the same `submissionId` saves once (kernel idempotency). */
export async function savePromo(_previous: PromoState, form: FormData): Promise<PromoState> {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  let parsed: Payload;
  try {
    parsed = JSON.parse(String(form.get("payload") ?? "")) as Payload;
  } catch {
    return { error: "kernel.validation_failed" };
  }
  try {
    await setPromo(
      {
        audience: "storefront",
        ...parsed,
        startsAt: parsed.startsAt ? new Date(parsed.startsAt) : null,
        endsAt: parsed.endsAt ? new Date(parsed.endsAt) : null,
      },
      actor,
      { origin: await requestOrigin(), idempotencyKey: String(form.get("submissionId") ?? "") },
    );
  } catch (error) {
    if (!isDomainError(error)) throw error;
    return {
      error: error.code,
      fields: Object.fromEntries((error.fields ?? []).map((issue) => [issue.path, issue.code])),
    };
  }
  revalidatePath("/settings/promo");
  return { done: "saved" };
}

/** "Show again to everyone": visitors who closed the promo see it once more. */
export async function bumpPromo(_previous: PromoState, form: FormData): Promise<PromoState> {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const expectedRev = Number(form.get("expectedRev"));
  try {
    await bumpPromoVersion(
      { audience: "storefront", expectedRev: Number.isInteger(expectedRev) ? expectedRev : -1 },
      actor,
      { origin: await requestOrigin() },
    );
  } catch (error) {
    if (!isDomainError(error)) throw error;
    return { error: error.code };
  }
  revalidatePath("/settings/promo");
  return { done: "bumped" };
}
