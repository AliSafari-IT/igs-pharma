import { PROMO_LIMITS } from "@igs/config";
import { isDomainError } from "@igs/kernel";
import { uploadPromoMedia } from "@igs/module-promo";
import { NextResponse } from "next/server";

import { requestOrigin, requireStaffActor } from "../../../../server/actor";
import { ensureKernelConfigured } from "../../../../server/kernel";

export const dynamic = "force-dynamic";

const json = (body: unknown, status: number) =>
  NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

/**
 * Uploads a promo video (igs-pharma#268): multipart, one `file`. The browser's file name and type are
 * ignored; the command decides what the bytes are and how big they may be (`promo.media_invalid`).
 * Staff only, and only from this site (no cross-site form posts). A route handler rather than a
 * Server Action because a 50 MB body is not an action's business.
 */
export async function POST(request: Request): Promise<Response> {
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.headers.get("host")) {
    return json({ error: "kernel.forbidden" }, 403);
  }
  // signed out (or 2-step login to do): the same redirect as any page; the form shows a plain failure
  const actor = await requireStaffActor();
  // refuse early what cannot fit, before buffering it (the multipart envelope adds a little)
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > PROMO_LIMITS.mediaBytes + 1024 * 1024) {
    return json({ error: "promo.media_invalid", fields: [{ path: "file", code: "size" }] }, 413);
  }
  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get("file");
  } catch {
    return json({ error: "promo.media_invalid", fields: [{ path: "file", code: "type" }] }, 400);
  }
  if (!(file instanceof File)) {
    return json({ error: "promo.media_invalid", fields: [{ path: "file", code: "type" }] }, 400);
  }
  await ensureKernelConfigured();
  try {
    const stored = await uploadPromoMedia(
      { data: new Uint8Array(await file.arrayBuffer()) },
      actor,
      { origin: await requestOrigin() },
    );
    return json(stored, 201);
  } catch (error) {
    if (!isDomainError(error)) throw error;
    const status = error.kind === "Forbidden" ? 403 : 400;
    return json({ error: error.code, fields: error.fields }, status);
  }
}
