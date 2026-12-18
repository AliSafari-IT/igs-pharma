"use server";

import type { EmailLogoMode, EmailTexts, EmailTone } from "@igs/config";
import { isDomainError } from "@igs/kernel";
import {
  archiveEmailImage,
  archiveTemplate,
  cancelCampaign,
  createCampaign,
  previewAudience,
  saveTemplate,
  sendTestEmail,
} from "@igs/module-messaging";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requestOrigin, requireStaffActor } from "../../server/actor";
import { ensureKernelConfigured } from "../../server/kernel";
import { storefrontUrl } from "../../server/storefront-url";

/** The answer of an e-mail centre form (igs-pharma#298). */
export interface EmailFormState {
  readonly error?: string;
  /** One issue code per refused field (`subject.nl`, `buttonUrl.fr`, `addresses.3`…). */
  readonly fields?: Readonly<Record<string, string>>;
  readonly done?: "saved" | "tested" | "archived" | "checked";
  /** After "Check who gets it": the counts, and the confirmed form to send. */
  readonly preview?: {
    readonly recipients: number;
    readonly unknownAddresses: number;
    readonly withoutConsent: number;
  };
}

const refused = (error: unknown): EmailFormState => {
  if (!isDomainError(error)) throw error;
  return {
    error: error.code,
    fields: Object.fromEntries((error.fields ?? []).map((issue) => [issue.path, issue.code])),
  };
};

/** The shop's origin, for the links in a mail; `null` when STOREFRONT_URL is not set. */
const shopOrigin = (): string | null => {
  const url = storefrontUrl("/");
  return url ? new URL(url).origin : null;
};

interface TemplatePayload {
  readonly id: string | null;
  readonly category: "system" | "service" | "promotional" | "newsletter";
  readonly name: string;
  readonly enabled: boolean;
  readonly texts: EmailTexts;
  readonly look?: {
    readonly tone: EmailTone;
    readonly logoMode: EmailLogoMode;
    readonly logoImageId: string | null;
    readonly logoSize: number;
  };
  readonly expectedRev: number;
}

/** Creates or saves a template; a new one opens on its own page. */
export async function saveTemplateAction(
  _previous: EmailFormState,
  form: FormData,
): Promise<EmailFormState> {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  let payload: TemplatePayload;
  try {
    payload = JSON.parse(String(form.get("payload") ?? "")) as TemplatePayload;
  } catch {
    return { error: "kernel.validation_failed" };
  }
  let id: string;
  try {
    ({ id } = await saveTemplate(payload, actor, {
      origin: await requestOrigin(),
      idempotencyKey: String(form.get("submissionId") ?? ""),
    }));
  } catch (error) {
    return refused(error);
  }
  revalidatePath("/emails");
  if (!payload.id) redirect(`/emails/templates/${id}?saved=1`);
  revalidatePath(`/emails/templates/${id}`);
  return { done: "saved" };
}

/** Archives a template (not a system one). */
export async function archiveTemplateAction(
  _previous: EmailFormState,
  form: FormData,
): Promise<EmailFormState> {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  try {
    await archiveTemplate({ id: String(form.get("id") ?? "") }, actor, {
      origin: await requestOrigin(),
    });
  } catch (error) {
    return refused(error);
  }
  revalidatePath("/emails");
  redirect("/emails?archived=1");
}

/** Takes an uploaded logo off the list (refused while an e-mail shows it). */
export async function archiveEmailImageAction(id: string): Promise<EmailFormState> {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  try {
    await archiveEmailImage({ id }, actor, { origin: await requestOrigin() });
  } catch (error) {
    return refused(error);
  }
  return { done: "archived" };
}

/** Sends the saved template to the staff member who asks. */
export async function sendTestAction(
  _previous: EmailFormState,
  form: FormData,
): Promise<EmailFormState> {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  try {
    await sendTestEmail(
      { templateId: String(form.get("id") ?? ""), shopUrl: shopOrigin() },
      actor,
      { origin: await requestOrigin(), idempotencyKey: String(form.get("submissionId") ?? "") },
    );
  } catch (error) {
    return refused(error);
  }
  revalidatePath("/emails");
  return { done: "tested" };
}

/** The address list as typed: one per line, or separated by commas, semicolons or spaces. */
const splitAddresses = (value: string): string[] =>
  value
    .split(/[\s,;]+/)
    .map((v) => v.trim())
    .filter((v) => v !== "");

function audienceOf(form: FormData) {
  const templateId = String(form.get("templateId") ?? "");
  return form.get("audience") === "all_customers"
    ? { templateId, audience: "all_customers" as const }
    : {
        templateId,
        audience: "addresses" as const,
        addresses: splitAddresses(String(form.get("addresses") ?? "")),
      };
}

/**
 * The send form, in two steps: `intent=check` counts who would get the mail (nothing is written);
 * `intent=send` makes the send. A double click sends once (the submission id is the idempotency key).
 */
export async function sendCampaignAction(
  _previous: EmailFormState,
  form: FormData,
): Promise<EmailFormState> {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const audience = audienceOf(form);
  if (audience.audience === "addresses" && audience.addresses.length === 0) {
    return { error: "messaging.addresses_invalid", fields: { addresses: "required" } };
  }
  if (form.get("intent") !== "send") {
    try {
      const preview = await previewAudience(audience, actor, { origin: await requestOrigin() });
      return { done: "checked", preview };
    } catch (error) {
      return refused(error);
    }
  }
  const when = String(form.get("scheduledAt") ?? "");
  const scheduledAt = form.get("timing") === "later" && when ? new Date(when) : null;
  if (scheduledAt && Number.isNaN(scheduledAt.getTime())) {
    return { error: "messaging.campaign_invalid", fields: { scheduledAt: "required" } };
  }
  let campaignId: string;
  try {
    ({ campaignId } = await createCampaign(
      { ...audience, scheduledAt, shopUrl: shopOrigin() },
      actor,
      { origin: await requestOrigin(), idempotencyKey: String(form.get("submissionId") ?? "") },
    ));
  } catch (error) {
    return refused(error);
  }
  revalidatePath("/emails");
  redirect(`/emails/campaigns/${campaignId}?created=1`);
}

/** Cancels a scheduled send or stops a running one. */
export async function cancelCampaignAction(
  _previous: EmailFormState,
  form: FormData,
): Promise<EmailFormState> {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const id = String(form.get("id") ?? "");
  try {
    await cancelCampaign({ id }, actor, { origin: await requestOrigin() });
  } catch (error) {
    return refused(error);
  }
  revalidatePath("/emails");
  revalidatePath(`/emails/campaigns/${id}`);
  return { done: "saved" };
}
