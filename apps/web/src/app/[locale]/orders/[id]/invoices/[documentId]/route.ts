import { getFeatureFlags } from "@igs/config/feature-flags";
import { isDomainError } from "@igs/kernel";
import { getOrderDocument, renderDocumentPdf } from "@igs/module-invoicing";
import { logger } from "@igs/observability/logger";
import type { NextRequest } from "next/server";

import { statusTokenOf, uuidOf } from "../../../../../../lib/checkout-area";
import { cartActor } from "../../../../../../server/cart";

interface Context {
  readonly params: Promise<{ locale: string; id: string; documentId: string }>;
}

const refuse = (status: number) =>
  new Response(null, { status, headers: { "cache-control": "no-store" } });

/**
 * The PDF of an order's invoice or credit note (igs-pharma#309), for whoever can open the order: its
 * account, the cart cookie or the status link (`?t=`). Drawn from the saved document each time and
 * never cached: it carries a name and an address. A document that exists stays available when asking
 * for new invoices is switched off.
 */
export async function GET(request: NextRequest, { params }: Context): Promise<Response> {
  const { id, documentId: rawDocumentId } = await params;
  const orderId = uuidOf(id);
  const documentId = uuidOf(rawDocumentId);
  if (!orderId || !documentId || !getFeatureFlags().cart) return refuse(404);
  const statusToken = statusTokenOf(request.nextUrl.searchParams.get("t"));
  try {
    const { actor, token } = await cartActor();
    const document = await getOrderDocument(
      { orderId, documentId, cartToken: token, ...(statusToken ? { statusToken } : {}) },
      actor,
    );
    const pdf = await renderDocumentPdf(document);
    return new Response(new Blob([pdf], { type: "application/pdf" }), {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="${document.reference}.pdf"`,
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
        "x-robots-tag": "noindex",
      },
    });
  } catch (error) {
    // not theirs and not there read the same
    if (isDomainError(error)) return refuse(404);
    logger.error({ event: "storefront.invoice_failed", err: error }, "storefront.invoice_failed");
    return refuse(500);
  }
}
