import { authEnv } from "@igs/config/env";

/**
 * The storefront's public address (`STOREFRONT_URL`), or `undefined` when it is not configured or is
 * not a valid URL: then the back-office shows no webshop link and the early-access mail has none.
 * Only the origin is used, so nothing else in the setting can reach a link.
 */
export function storefrontUrl(path = "/"): string | undefined {
  const parsed = authEnv.shape.STOREFRONT_URL.safeParse(process.env["STOREFRONT_URL"]);
  if (!parsed.success || !parsed.data) return undefined;
  const origin = new URL(parsed.data);
  if (origin.protocol !== "https:" && origin.protocol !== "http:") return undefined;
  return new URL(path, origin.origin).toString();
}
