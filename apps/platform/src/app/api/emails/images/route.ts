import { EMAIL_IMAGE_LIMITS } from "@igs/config";
import { isDomainError } from "@igs/kernel";
import { uploadEmailImage } from "@igs/module-messaging";
import { PERMISSIONS, hasPermission } from "@igs/rbac";
import { NextResponse } from "next/server";

import { requestOrigin, requireStaffActor } from "../../../../server/actor";
import { ensureKernelConfigured } from "../../../../server/kernel";

export const dynamic = "force-dynamic";

/** What a multipart envelope may add around the file (boundaries, headers, the name). */
const ENVELOPE_BYTES = 64 * 1024;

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

const refused = (code: "size" | "type", status: number) =>
  json({ error: "messaging.image_invalid", fields: [{ path: "file", code }] }, status);

/**
 * Uploads a logo image for the e-mail centre: multipart, one `file`, at most 512 KB. The browser's
 * type is ignored (the command reads what the bytes are); its file name is kept, cleaned, so staff
 * recognise the file. Staff with `messaging.templates.manage` only, and only from this site.
 */
export async function POST(request: Request): Promise<Response> {
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.headers.get("host")) {
    return json({ error: "kernel.forbidden" }, 403);
  }
  const actor = await requireStaffActor();
  // the permission first: nobody without it gets a single byte of their body read
  if (!hasPermission(actor.roles, PERMISSIONS.messaging.templatesManage)) {
    return json({ error: "kernel.forbidden" }, 403);
  }
  const declared = request.headers.get("content-length");
  const length = declared !== null && /^\d{1,12}$/.test(declared) ? Number(declared) : null;
  const limit = EMAIL_IMAGE_LIMITS.bytes + ENVELOPE_BYTES;
  if (length === null) return refused("size", 411);
  if (length > limit) return refused("size", 413);
  const body = await readBounded(request, limit);
  if (body === null) return refused("size", 413);
  let file: FormDataEntryValue | null;
  try {
    const contentType = request.headers.get("content-type") ?? "";
    file = (await new Response(body, { headers: { "content-type": contentType } }).formData()).get(
      "file",
    );
  } catch {
    return refused("type", 400);
  }
  if (!(file instanceof File)) return refused("type", 400);
  await ensureKernelConfigured();
  try {
    const stored = await uploadEmailImage(
      { data: new Uint8Array(await file.arrayBuffer()), filename: file.name },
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
