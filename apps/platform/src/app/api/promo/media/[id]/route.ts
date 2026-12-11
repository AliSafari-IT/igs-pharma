import { isDomainError } from "@igs/kernel";
import { readPromoMedia } from "@igs/module-promo";

import { requireStaffActor } from "../../../../../server/actor";
import { ensureKernelConfigured } from "../../../../../server/kernel";

export const dynamic = "force-dynamic";

/** One `bytes=a-b` range of an uploaded video, for the back-office preview (drafts included). Staff only. */
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const match = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get("range") ?? "");
  const start = match ? Number(match[1]) : 0;
  const end = match?.[2] ? Number(match[2]) : null;
  // a preview needs no more than a window at a time; the browser asks for the rest as it plays
  const cap = start + 4 * 1024 * 1024 - 1;
  try {
    const slice = await readPromoMedia(
      { id, start, end: end === null ? cap : Math.min(end, cap) },
      actor,
    );
    if (!slice) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(slice.bytes), {
      status: 206,
      headers: {
        "content-type": slice.contentType,
        "content-length": String(slice.bytes.length),
        "content-range": `bytes ${slice.start}-${slice.end}/${slice.byteSize}`,
        "accept-ranges": "bytes",
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (error) {
    if (isDomainError(error))
      return new Response(null, { status: error.kind === "Forbidden" ? 403 : 400 });
    throw error;
  }
}
