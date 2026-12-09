// Every test sees the code's stand-ins as the pharmacy details (igs-pharma#259) instead of reading the
// database; `pharmacy-identity.test.ts` tests the real reader.
import { PHARMACY_IDENTITY } from "@igs/config";
import { vi } from "vitest";

vi.mock("../src/server/pharmacy", () => ({
  pharmacyIdentity: async () => PHARMACY_IDENTITY,
  resetPharmacyIdentityCache: () => {},
}));
