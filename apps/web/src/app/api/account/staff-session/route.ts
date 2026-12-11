import { endStaffCustomerSession } from "@igs/auth";
import { locales } from "@igs/i18n";
import type { NextRequest } from "next/server";

import { customerSessionCookies } from "../../../../request-helpers";
import { ensureKernelConfigured } from "../../../../server/kernel";
import { clearSessionCookies, staffSignInPage } from "../../../../staff-session";

export const dynamic = "force-dynamic";

/**
 * `GET /api/account/staff-session?locale=nl`: a staff account signed in to the webshop. Ends that
 * webshop session (only if it IS a staff account's: a customer's is left alone) and clears the
 * cookie, then a 303 with a RELATIVE Location to the sign-in page, which says to use the
 * back-office. A GET because the account pages redirect here; it changes nothing but the caller's
 * own webshop session.
 */
export async function GET(request: NextRequest): Promise<Response> {
  const asked = request.nextUrl.searchParams.get("locale") ?? "";
  const locale = (locales as readonly string[]).includes(asked) ? asked : "nl";
  await ensureKernelConfigured();
  await endStaffCustomerSession(request.headers);
  const headers = new Headers({ location: staffSignInPage(locale), "cache-control": "no-store" });
  for (const cookie of clearSessionCookies(customerSessionCookies())) {
    headers.append("set-cookie", cookie);
  }
  return new Response(null, { status: 303, headers });
}
