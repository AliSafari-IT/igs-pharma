import { PROMO_LIMITS } from "@igs/config";
import { isDomainError } from "@igs/kernel";
import { uploadPromoMedia } from "@igs/module-promo";
import { PERMISSIONS, hasPermission } from "@igs/rbac";
import { NextResponse } from "next/server";

import { requestOrigin, requireStaffActor } from "../../../../server/actor";
import { ensureKernelConfigured } from "../../../../server/kernel";

export const dynamic = "force-dynamic";

/** What a multipart envelope may add around the file (boundaries, headers). */
const ENVELOPE_BYTES = 1024 * 1024;

/** The request body, or `null` as soon as it passes `limit` bytes (the rest is never read). */
async function readBounded(request: Request, limit: number): Promise<Uint8Array | null> {
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array(0);
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.byteLength;
  }
  return out;
}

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
  // the permission first: nobody without it gets a single byte of their body read
  if (!hasPermission(actor.roles, PERMISSIONS.storefront.promoManage)) {
    return json({ error: "kernel.forbidden" }, 403);
  }
  // a length is required and bounded up front (the multipart envelope adds a little) ...
  const declared = request.headers.get("content-length");
  const length = declared !== null && /^\d{1,12}$/.test(declared) ? Number(declared) : null;
  const limit = PROMO_LIMITS.mediaBytes + ENVELOPE_BYTES;
  if (length === null)
    return json({ error: "promo.media_invalid", fields: [{ path: "file", code: "size" }] }, 411);
  if (length > limit) {
    return json({ error: "promo.media_invalid", fields: [{ path: "file", code: "size" }] }, 413);
  }
  // ... and enforced while reading, whatever the header claimed: past the limit the body is dropped
  const body = await readBounded(request, limit);
  if (body === null) {
    return json({ error: "promo.media_invalid", fields: [{ path: "file", code: "size" }] }, 413);
  }
  let file: FormDataEntryValue | null;
  try {
    const contentType = request.headers.get("content-type") ?? "";
    file = (await new Response(body, { headers: { "content-type": contentType } }).formData()).get(
      "file",
    );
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
