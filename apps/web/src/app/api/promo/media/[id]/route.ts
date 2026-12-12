import { isDomainError } from "@igs/kernel";
import { getPublicPromoMediaMeta, readPublicPromoMedia } from "@igs/module-promo";

import { PROMO_CHUNK_BYTES, parseByteRange } from "../../../../../lib/promo-area";
import { ensureKernelConfigured } from "../../../../../server/kernel";
import { STOREFRONT_ACTOR } from "../../../../../server/storefront";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A promo video (igs-pharma#268), in ranges, as browsers and Safari in particular ask for it. Only the
 * videos of a promo that is switched on and inside its window are answered (anything else is a 404,
 * a draft's video included). While the shop is closed the proxy lets it through only in the preview.
 * The URL names the upload (a new upload is a new URL), so a few minutes of caching is safe.
 */
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return new Response(null, { status: 404 });
  try {
    await ensureKernelConfigured();
    const meta = await getPublicPromoMediaMeta({ id }, STOREFRONT_ACTOR);
    if (!meta) return new Response(null, { status: 404 });
    const etag = `"${meta.sha256}"`;
    const common = {
      "content-type": meta.contentType,
      "accept-ranges": "bytes",
      etag,
      "cache-control": "public, max-age=300",
      "x-content-type-options": "nosniff",
      "content-disposition": "inline",
    };
    if (request.headers.get("if-none-match") === etag) {
      return new Response(null, {
        status: 304,
        headers: { etag, "cache-control": common["cache-control"] },
      });
    }
    const range = parseByteRange(request.headers.get("range"), meta.byteSize);
    if (range === "unsatisfiable") {
      return new Response(null, {
        status: 416,
        headers: { "content-range": `bytes */${meta.byteSize}` },
      });
    }
    const start = range?.start ?? 0;
    const end = range ? Math.min(range.end, start + PROMO_CHUNK_BYTES - 1) : meta.byteSize - 1;
    const slice = await readPublicPromoMedia({ id, start, end }, STOREFRONT_ACTOR);
    if (!slice) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(slice.bytes), {
      status: range ? 206 : 200,
      headers: {
        ...common,
        "content-length": String(slice.bytes.length),
        ...(range
          ? { "content-range": `bytes ${slice.start}-${slice.end}/${slice.byteSize}` }
          : {}),
      },
    });
  } catch (error) {
    if (isDomainError(error)) return new Response(null, { status: 404 });
    throw error;
  }
}
