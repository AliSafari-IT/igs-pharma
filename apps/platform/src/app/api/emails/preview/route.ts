import {
  EMAIL_CATEGORIES,
  EMAIL_LOCALES,
  type EmailCategory,
  type EmailLook,
  type EmailTexts,
  SYSTEM_EMAILS,
  clampEmailLogoSize,
  emailLogoDataUrl,
  type emptyEmailText,
  escapeHtml,
  isEmailLogoMode,
  isEmailTone,
  isSystemEmailKey,
  renderEmail,
} from "@igs/config";
import { type Actor, isDomainError } from "@igs/kernel";
import { getEmailImage, sampleVariables } from "@igs/module-messaging";
import { getPublicPharmacyIdentity } from "@igs/module-pharmacy";
import { PERMISSIONS, hasPermission } from "@igs/rbac";

import { requireStaffActor } from "../../../../server/actor";
import { ensureKernelConfigured } from "../../../../server/kernel";
import { storefrontUrl } from "../../../../server/storefront-url";

export const dynamic = "force-dynamic";

/**
 * The e-mail centre's live preview (igs-pharma#298): the editor posts the texts it holds (saved or
 * not) into an iframe, and this answers the mail exactly as the worker will render it. The page's own
 * CSP would block a mail's inline styles, so this route is left out of the proxy and answers with a
 * policy of its own: no scripts, no requests out, inline styles only, framed by this origin only.
 * Staff with `messaging.read`; nothing is written.
 */
const HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "content-security-policy":
    "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
  "x-frame-options": "SAMEORIGIN",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "cache-control": "private, no-store",
};

const message = (text: string, status = 200) =>
  new Response(
    `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#4b5b69;padding:24px;">${escapeHtml(text)}</body></html>`,
    { status, headers: HEADERS },
  );

/** The texts as posted, every field a string within bounds (the renderer escapes them). */
function textsOf(value: unknown): EmailTexts {
  const source = (typeof value === "object" && value !== null ? value : {}) as Record<
    string,
    Record<string, unknown>
  >;
  const out = {} as Record<string, ReturnType<typeof emptyEmailText>>;
  for (const locale of EMAIL_LOCALES) {
    const t = source[locale] ?? {};
    const field = (name: string, max: number) =>
      typeof t[name] === "string" ? (t[name] as string).slice(0, max) : "";
    out[locale] = {
      subject: field("subject", 300),
      preheader: field("preheader", 300),
      heading: field("heading", 300),
      body: field("body", 10000),
      buttonText: field("buttonText", 100),
      buttonUrl: field("buttonUrl", 1000),
    };
  }
  return out as EmailTexts;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The look as posted; anything unknown reads as the default. */
function lookOf(value: unknown): EmailLook & { readonly logoImageId: string | null } {
  const v = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  const logoMode = isEmailLogoMode(v.logoMode) ? v.logoMode : "default";
  const logoImageId =
    typeof v.logoImageId === "string" && UUID.test(v.logoImageId) ? v.logoImageId : null;
  return {
    tone: isEmailTone(v.tone) ? v.tone : "none",
    logoMode: logoMode === "custom" && !logoImageId ? "default" : logoMode,
    logoSize: clampEmailLogoSize(v.logoSize),
    logoImageId,
  };
}

/** The logo as a data: image (the policy above allows those, and nothing from outside). */
async function logoOf(
  look: ReturnType<typeof lookOf>,
  actor: Actor,
): Promise<{ src?: string; natural?: { width: number; height: number } }> {
  if (look.logoMode === "none") return {};
  if (look.logoMode === "custom" && look.logoImageId) {
    try {
      const image = await getEmailImage({ id: look.logoImageId }, actor);
      return {
        src: `data:${image.contentType};base64,${image.data.toString("base64")}`,
        natural: { width: image.width, height: image.height },
      };
    } catch (error) {
      if (!isDomainError(error)) throw error;
      // a removed image: the mark, as the worker does
    }
  }
  return { src: emailLogoDataUrl() };
}

export async function POST(request: Request) {
  // signed out or 2-step login to do: off to sign-in (it shows nothing inside the frame)
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  if (!hasPermission(actor.roles, PERMISSIONS.messaging.read)) {
    return message("Your role can't see e-mails.", 403);
  }
  let payload: {
    category?: unknown;
    systemKey?: unknown;
    locale?: unknown;
    texts?: unknown;
    look?: unknown;
  };
  try {
    const form = await request.formData();
    payload = JSON.parse(String(form.get("payload") ?? "{}")) as typeof payload;
  } catch {
    return message("The preview could not be read.", 400);
  }
  const category = (EMAIL_CATEGORIES as readonly unknown[]).includes(payload.category)
    ? (payload.category as EmailCategory)
    : "service";
  const locale = typeof payload.locale === "string" ? payload.locale : "nl";
  // an automatic mail shows made-up values (an order number, a code), as in a test mail
  const systemKey =
    typeof payload.systemKey === "string" && isSystemEmailKey(payload.systemKey)
      ? payload.systemKey
      : null;
  const shopUrl = storefrontUrl("/") ?? "https://igs-pharma.be";
  try {
    const identity = await getPublicPharmacyIdentity({}, actor);
    const look = lookOf(payload.look);
    const logo = await logoOf(look, actor);
    const rendered = renderEmail({
      category,
      locale,
      texts: textsOf(payload.texts),
      name: "Marie",
      footer: {
        shopName: identity.name,
        street: identity.address.street,
        postalCode: identity.address.postalCode,
        city: identity.address.city,
        phone: identity.phone,
        email: identity.email,
        vatNumber: identity.vatNumber,
      },
      shopUrl,
      variables: systemKey ? sampleVariables(shopUrl) : undefined,
      reason: systemKey ? SYSTEM_EMAILS[systemKey].reason : undefined,
      look,
      logoSrc: logo.src,
      logoNatural: logo.natural,
    });
    return new Response(rendered.html, { headers: HEADERS });
  } catch (error) {
    if (isDomainError(error)) return message("The preview is not available.", 400);
    throw error;
  }
}
