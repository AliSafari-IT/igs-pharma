import { FreshSessionRequiredError, requireFreshSession } from "@igs/auth";
import { locales } from "@igs/i18n";
import type { NextRequest } from "next/server";

import { requireCustomer } from "../../../../server/customer";
import { buildAccountExport } from "../../../../server/data-export";

export const dynamic = "force-dynamic";

/**
 * `GET /api/account/data-export?locale=nl`: "Download my data" on My privacy (GDPR art. 15(3), 20).
 * Signed out goes to the sign-in page; a sign-in older than ten minutes goes back to My privacy with
 * "sign in again" (D-044: the same rule as the other sensitive privacy actions). The file holds
 * health-revealing order lines: never cached.
 */
export async function GET(request: NextRequest): Promise<Response> {
  const asked = request.nextUrl.searchParams.get("locale") ?? "";
  const locale = (locales as readonly string[]).includes(asked) ? asked : "nl";
  const session = await requireCustomer(locale, "/account/privacy");
  try {
    requireFreshSession(session);
  } catch (error) {
    if (!(error instanceof FreshSessionRequiredError)) throw error;
    return new Response(null, {
      status: 303,
      headers: {
        location: `/${locale}/account/privacy?result=freshRequired`,
        "cache-control": "no-store",
      },
    });
  }
  const data = await buildAccountExport(session.actor);
  const day = data.exportedAt.slice(0, 10);
  return new Response(`${JSON.stringify(data, null, 2)}\n`, {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="igs-pharma-my-data-${day}.json"`,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
