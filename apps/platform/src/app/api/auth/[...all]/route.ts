import { getAuth, getStaffAppAuth, staffAuthMode } from "@igs/auth";

import { ensureAuthConfigured } from "../../../../server/kernel";

/**
 * The staff sign-in routes, mounted in the platform only: `AUTH_URL` is this app's origin, so passkeys
 * are bound to it. Better Auth's (36b) by default; `@asafarim/app-auth`'s with STAFF_AUTH_MODE=app-auth
 * (#254, passkeys only). The composition root runs first because it wires the audit of factor changes
 * (and, for app-auth, the enrolment code mail).
 */
async function handler(request: Request): Promise<Response> {
  ensureAuthConfigured();
  if (staffAuthMode() === "app-auth") return getStaffAppAuth().handle(request);
  return getAuth().handler(request);
}

export { handler as GET, handler as POST };
