import { authEnv } from "@igs/config/env";

/**
 * The back-office sign-in page (`BACK_OFFICE_URL` + `/sign-in`), for staff who land on the customer
 * sign-in; `undefined` when the setting is missing or is not an http/https URL (then no link is
 * shown). Only the origin of the setting is used.
 */
export function backOfficeSignInUrl(): string | undefined {
  const parsed = authEnv.shape.BACK_OFFICE_URL.safeParse(process.env["BACK_OFFICE_URL"]);
  if (!parsed.success || !parsed.data) return undefined;
  const origin = new URL(parsed.data);
  if (origin.protocol !== "https:" && origin.protocol !== "http:") return undefined;
  return new URL("/sign-in", origin.origin).toString();
}
