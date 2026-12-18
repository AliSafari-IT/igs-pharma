"use server";

import { isDomainError } from "@igs/kernel";
import {
  archiveProcessingActivity,
  assessBreach,
  createBreach,
  createProcessingActivity,
  recordBreachAuthorityNotice,
  recordBreachSubjectNotice,
  transitionBreach,
  updateBreach,
  updateProcessingActivity,
} from "@igs/module-privacy";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { brusselsInputToIso } from "../../components/breach-labels";
import { requestOrigin, requireStaffActor } from "../../server/actor";
import { ensureKernelConfigured } from "../../server/kernel";

/**
 * The breach register (GDPR art. 33–34) and the register of processing activities (art. 30). Every
 * action runs one kernel command; a refusal comes back as its error code with what was typed.
 */

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};
const all = (form: FormData, name: string) =>
  form.getAll(name).filter((value): value is string => typeof value === "string");

export interface FormState {
  readonly error?: string;
  readonly values?: Readonly<Record<string, string | readonly string[]>>;
}

async function run(
  work: (origin: Awaited<ReturnType<typeof requestOrigin>>) => Promise<string>,
  values?: FormState["values"],
): Promise<FormState> {
  await ensureKernelConfigured();
  let target: string;
  try {
    target = await work(await requestOrigin());
  } catch (error) {
    if (!isDomainError(error)) throw error;
    return values ? { error: error.code, values } : { error: error.code };
  }
  revalidatePath("/privacy/breaches");
  revalidatePath("/privacy/register");
  redirect(target);
}

const breachFacts = (form: FormData) => ({
  title: text(form, "title"),
  awareAt: text(form, "awareAt"),
  occurredAt: text(form, "occurredAt"),
  natures: all(form, "natures"),
  dataCategories: all(form, "dataCategories"),
  description: text(form, "description"),
  subjectsApprox: text(form, "subjectsApprox"),
  recordsApprox: text(form, "recordsApprox"),
  consequences: text(form, "consequences"),
  measures: text(form, "measures"),
});

/** New breach and Edit facts: the form sends Brussels wall times (`datetime-local`). */
export async function saveBreach(_previous: FormState, form: FormData): Promise<FormState> {
  const actor = await requireStaffActor();
  const values = breachFacts(form);
  const breachId = text(form, "breachId");
  const input = {
    ...values,
    awareAt: brusselsInputToIso(values.awareAt),
    occurredAt: brusselsInputToIso(values.occurredAt),
  };
  return run(async (origin) => {
    if (breachId) {
      await updateBreach({ breachId, ...input }, actor, { origin });
      return `/privacy/breaches/${encodeURIComponent(breachId)}?saved=1`;
    }
    const created = await createBreach(input, actor, { origin });
    return `/privacy/breaches/${created.breachId}?created=1`;
  }, values);
}

export async function assess(_previous: FormState, form: FormData): Promise<FormState> {
  const actor = await requireStaffActor();
  const breachId = text(form, "breachId");
  const values = { risk: text(form, "risk"), reason: text(form, "reason") };
  return run(async (origin) => {
    await assessBreach({ breachId, ...values }, actor, { origin });
    return `/privacy/breaches/${encodeURIComponent(breachId)}?assessed=1`;
  }, values);
}

export async function recordAuthority(_previous: FormState, form: FormData): Promise<FormState> {
  const actor = await requireStaffActor();
  const breachId = text(form, "breachId");
  const values = {
    notifiedAt: text(form, "notifiedAt"),
    reference: text(form, "reference"),
    lateReason: text(form, "lateReason"),
  };
  return run(async (origin) => {
    await recordBreachAuthorityNotice(
      { breachId, ...values, notifiedAt: brusselsInputToIso(values.notifiedAt) },
      actor,
      { origin },
    );
    return `/privacy/breaches/${encodeURIComponent(breachId)}?authority=1`;
  }, values);
}

export async function recordSubjects(_previous: FormState, form: FormData): Promise<FormState> {
  const actor = await requireStaffActor();
  const breachId = text(form, "breachId");
  const told = text(form, "outcome") === "told";
  const values = {
    outcome: text(form, "outcome"),
    notifiedAt: text(form, "notifiedAt"),
    exemption: text(form, "exemption"),
  };
  return run(async (origin) => {
    await recordBreachSubjectNotice(
      told
        ? { breachId, notifiedAt: brusselsInputToIso(values.notifiedAt) }
        : { breachId, exemption: values.exemption },
      actor,
      { origin },
    );
    return `/privacy/breaches/${encodeURIComponent(breachId)}?subjects=1`;
  }, values);
}

export async function moveBreach(_previous: FormState, form: FormData): Promise<FormState> {
  const actor = await requireStaffActor();
  const breachId = text(form, "breachId");
  const to = text(form, "to");
  return run(async (origin) => {
    await transitionBreach({ breachId, to }, actor, { origin });
    return `/privacy/breaches/${encodeURIComponent(breachId)}?moved=${encodeURIComponent(to)}`;
  });
}

/** New and edit processing activity. */
export async function saveActivity(_previous: FormState, form: FormData): Promise<FormState> {
  const actor = await requireStaffActor();
  const activityId = text(form, "activityId");
  const values = {
    name: text(form, "name"),
    purpose: text(form, "purpose"),
    lawfulBasis: text(form, "lawfulBasis"),
    art9Condition: text(form, "art9Condition"),
    dataSubjects: text(form, "dataSubjects"),
    dataCategories: all(form, "dataCategories"),
    recipients: text(form, "recipients"),
    transfers: text(form, "transfers"),
    retention: text(form, "retention"),
    security: text(form, "security"),
  };
  return run(async (origin) => {
    if (activityId) {
      await updateProcessingActivity({ activityId, ...values }, actor, { origin });
    } else {
      await createProcessingActivity(values, actor, { origin });
    }
    return "/privacy/register?saved=1";
  }, values);
}

export async function archiveActivity(_previous: FormState, form: FormData): Promise<FormState> {
  const actor = await requireStaffActor();
  const activityId = text(form, "activityId");
  return run(async (origin) => {
    await archiveProcessingActivity({ activityId }, actor, { origin });
    return "/privacy/register?archived=1";
  });
}
