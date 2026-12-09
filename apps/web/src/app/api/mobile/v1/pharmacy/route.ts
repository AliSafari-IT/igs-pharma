import { openingHoursIn } from "@igs/config";

import { mobileJson } from "../../../../../server/mobile-api";
import { pharmacyIdentity } from "../../../../../server/pharmacy";

/**
 * `GET /api/mobile/v1/pharmacy`: the public identity block of the storefront footer. While
 * `isPlaceholder` is true the app marks every value as a stand-in, as the website does.
 *
 * v1 never changes shape (the app copies the type in `apps/mobile/src/api/types.ts`), so the
 * fields are listed here rather than passing the whole identity: a field added to the identity
 * later (the VAT number, milestone 5.1) stays off v1 until a new version carries it.
 *
 * The details are the owner's, from the back-office (igs-pharma#259). v1's `openingHours` is one
 * string: the language asked for with `?locale=nl|fr|de|en`, Dutch otherwise.
 */
export async function GET(request: Request) {
  const identity = await pharmacyIdentity();
  const { isPlaceholder, name, address, phone, email, pharmacistTitular, authorisationNumber } =
    identity;
  return mobileJson({
    isPlaceholder,
    name,
    address: {
      street: address.street,
      postalCode: address.postalCode,
      city: address.city,
      country: address.country,
    },
    phone,
    email,
    pharmacistTitular,
    authorisationNumber,
    openingHours: openingHoursIn(identity, new URL(request.url).searchParams.get("locale") ?? ""),
  });
}
