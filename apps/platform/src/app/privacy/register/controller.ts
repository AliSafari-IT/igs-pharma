import type { Actor } from "@igs/kernel";
import { getPublicPharmacyIdentity } from "@igs/module-pharmacy";

/** The controller line of the register (art. 30(1)(a)), from the pharmacy details. */
export async function controllerLine(actor: Actor): Promise<string> {
  const p = await getPublicPharmacyIdentity({}, actor);
  return [
    p.legalName || p.name,
    `${p.address.street}, ${p.address.postalCode} ${p.address.city}`,
    p.vatNumber ? `VAT ${p.vatNumber}` : "",
    p.email,
    p.phone,
  ]
    .filter(Boolean)
    .join(" · ");
}
