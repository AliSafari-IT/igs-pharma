import { isDomainError } from "@igs/kernel";
import { getDocumentForStaff, renderDocumentPdf } from "@igs/module-invoicing";

import { requireStaffActor } from "../../../server/actor";
import { ensureKernelConfigured } from "../../../server/kernel";

/**
 * An invoice or credit note as a PDF (igs-pharma#309), drawn from the saved document each time. Staff
 * with `invoicing.read` (checked by the query). It carries a name and an address: never cached.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const refuse = (status: number, message: string) =>
  new Response(message, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const { id } = await params;
  if (!UUID.test(id)) return refuse(404, "No such document.");
  try {
    const document = await getDocumentForStaff({ documentId: id }, actor);
    const pdf = await renderDocumentPdf(document);
    return new Response(new Blob([pdf], { type: "application/pdf" }), {
      status: 200,
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `inline; filename="${document.reference}.pdf"`,
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (error) {
    if (!isDomainError(error)) throw error;
    if (error.code === "invoicing.document_not_found") return refuse(404, "No such document.");
    return refuse(403, "You can't open this document.");
  }
}
