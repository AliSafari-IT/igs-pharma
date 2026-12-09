import { locales } from "@igs/i18n";
import { type NextRequest, NextResponse } from "next/server";

import { passSecret } from "../../../early-access";
import { currentStorefrontGate } from "../../../launch-gate";
import {
  PREVIEW_COOKIE,
  PREVIEW_COOKIE_OPTIONS,
  createPreview,
  guestPreviewEnabled,
} from "../../../preview";

export const dynamic = "force-dynamic";

/** A 303 with a RELATIVE Location (never built from `request.url`, igs-pharma#199). */
function seeOther(path: string): NextResponse {
  return new NextResponse(null, {
    status: 303,
    headers: { location: path, "cache-control": "no-store" },
  });
}

/**
 * Starts a guest preview (igs-pharma#264): the coming-soon page's "Look around the shop" link. No
 * account, no database: a signed cookie that lets this browser see the browsing pages for
 * `PREVIEW_TTL_S`, then a 303 to the shop's home page in the chosen language. With the shop open there
 * is nothing to preview; with the preview switched off (`GUEST_PREVIEW=off`) or no signing secret it
 * sends the visitor back to the coming-soon page.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const asked = request.nextUrl.searchParams.get("locale") ?? "";
  const locale = (locales as readonly string[]).includes(asked) ? asked : "nl";
  if (!(await currentStorefrontGate()).closed) return seeOther(`/${locale}`);
  const secret = passSecret(process.env);
  if (!guestPreviewEnabled() || !secret) return seeOther("/");
  const response = seeOther(`/${locale}`);
  response.cookies.set({
    name: PREVIEW_COOKIE,
    value: createPreview(secret, Date.now()),
    ...PREVIEW_COOKIE_OPTIONS,
  });
  return response;
}
