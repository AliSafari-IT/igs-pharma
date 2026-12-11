/**
 * A staff account signed in to the webshop (a staff session never works here, `@igs/auth`). The
 * account pages send it to this route, which ends that webshop session and lands on the sign-in page
 * with a message pointing to the back-office. Reachable while the shop is closed (`proxy.ts`).
 */
export const STAFF_SESSION_PATH = "/api/account/staff-session";

/** `?staff=1` on the sign-in page: the message for a staff account. */
export const STAFF_SIGN_IN_FLAG = "staff";

/** The sign-in page a staff account lands on, in its language. */
export function staffSignInPage(locale: string): string {
  return `/${locale}/account/sign-in?${STAFF_SIGN_IN_FLAG}=1`;
}

/** Whether the sign-in page should show the staff message. */
export function showsStaffMessage(
  params: Readonly<Record<string, string | string[] | undefined>>,
): boolean {
  return params[STAFF_SIGN_IN_FLAG] === "1";
}

/**
 * `Set-Cookie` values that clear the customer session cookies `names` (`customerSessionCookies`).
 * A `__Secure-` or `__Host-` cookie is only cleared by a Secure one; `__Host-` also needs `Path=/`
 * and no Domain, which every value here has.
 */
export function clearSessionCookies(names: readonly string[]): string[] {
  return names.map(
    (name) =>
      `${name}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${name.startsWith("__") ? "; Secure" : ""}`,
  );
}
