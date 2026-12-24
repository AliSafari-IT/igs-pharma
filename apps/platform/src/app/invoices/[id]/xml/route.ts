import { isDomainError } from "@igs/kernel";
import { getDocumentUblForStaff } from "@igs/module-invoicing";

import { requireStaffActor } from "../../../../server/actor";
import { ensureKernelConfigured } from "../../../../server/kernel";

/**
 * The e-invoice of a company exactly as it goes over Peppol (igs-pharma#311). Staff with
 * `invoicing.read` (checked by the query). A download, never shown: it is XML with what people typed.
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
    const { reference, ubl } = await getDocumentUblForStaff({ documentId: id }, actor);
    return new Response(ubl, {
      status: 200,
      headers: {
        "content-type": "application/xml; charset=utf-8",
        "content-disposition": `attachment; filename="${reference}.xml"`,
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
