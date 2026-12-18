import { isDomainError } from "@igs/kernel";
import { getEmailImage } from "@igs/module-messaging";
import { PERMISSIONS, hasPermission } from "@igs/rbac";

import { requireStaffActor } from "../../../../../server/actor";
import { ensureKernelConfigured } from "../../../../../server/kernel";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * An uploaded logo image, for the thumbnails of the e-mail editor. Staff with `messaging.read`; the
 * type is the one read from the bytes at upload, and the browser may not guess another (`nosniff`).
 * An image never changes, so it may be kept (privately) for a day.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  if (!UUID.test(id)) return new Response(null, { status: 404 });
  const actor = await requireStaffActor();
  if (!hasPermission(actor.roles, PERMISSIONS.messaging.read)) {
    return new Response(null, { status: 403 });
  }
  await ensureKernelConfigured();
  try {
    const image = await getEmailImage({ id }, actor);
    return new Response(new Uint8Array(image.data), {
      headers: {
        "content-type": image.contentType,
        "content-length": String(image.data.byteLength),
        "cache-control": "private, max-age=86400, immutable",
        "x-content-type-options": "nosniff",
        "content-security-policy": "default-src 'none'; sandbox",
        etag: `"${image.sha256}"`,
      },
    });
  } catch (error) {
    if (isDomainError(error)) return new Response(null, { status: 404 });
    throw error;
  }
}
