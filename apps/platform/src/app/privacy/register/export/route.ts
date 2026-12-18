import { isDomainError } from "@igs/kernel";
import { listProcessingActivities, processingRegisterCsv } from "@igs/module-privacy";

import { requireStaffActor } from "../../../../server/actor";
import { ensureKernelConfigured } from "../../../../server/kernel";
import { controllerLine } from "../controller";

/**
 * The register of processing activities as CSV (GDPR art. 30(4): made available to the Data
 * Protection Authority on request). `privacy.register.read`, checked by the query.
 */
export async function GET(): Promise<Response> {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  let csv: string;
  try {
    csv = processingRegisterCsv(
      await listProcessingActivities({}, actor),
      await controllerLine(actor),
    );
  } catch (error) {
    if (!isDomainError(error)) throw error;
    return new Response("You can't download the register.", {
      status: error.code === "kernel.forbidden" ? 403 : 409,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
    });
  }
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels" }).format(new Date());
  // a BOM so spreadsheet programs read the accents as UTF-8
  return new Response(`\uFEFF${csv}`, {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="processing-register-${day}.csv"`,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
