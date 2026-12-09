/**
 * The English text staff see on the "Pharmacy details" page (igs-pharma#259): error codes and the
 * per-field issues of `validatePharmacyDetails` (D-006: the kernel carries no text).
 */
const ERRORS: Record<string, string> = {
  "pharmacy.details_invalid": "Some details need a correction: see the fields marked below.",
  "pharmacy.details_stale":
    "Someone saved the details in the meantime. Reload the page to see them, then make your change again.",
  "identity.fresh_mfa_required": "Confirm it's you with your passkey first, then try again.",
  "kernel.forbidden": "Only the owner can change the pharmacy details.",
  "kernel.validation_failed": "Some details are not valid. Reload the page and try again.",
};

export function pharmacyErrorMessage(code: string | undefined): string {
  return (code && ERRORS[code]) || "That did not work. Try again in a moment.";
}

const ISSUES: Record<string, string> = {
  required: "Fill this in.",
  too_long: "This is too long.",
  invalid: "This is not in the expected format.",
  stand_in: "Still a stand-in in [brackets]: fill in the real value before you confirm.",
};

/** The message under a field, with a hint for the fields that have a format. */
export function pharmacyFieldMessage(field: string, code: string | undefined): string | undefined {
  if (!code) return undefined;
  if (field === "openingWeek" && code === "required")
    return "Enter the hours of at least one day before you confirm.";
  if (field.startsWith("openingWeek.") && code === "invalid")
    return "Check the times: each span closes after it opens, and the second span starts after the first ends.";
  if (code === "invalid") {
    if (field === "postalCode") return "A Belgian postal code has 4 digits, for example 2000.";
    if (field === "vatNumber")
      return "Not a valid Belgian VAT number: check the 10 digits, for example BE 0123.456.749.";
    if (field === "phone") return "Use digits, spaces and + only, for example +32 3 123 45 67.";
    if (field === "email") return "This is not an e-mail address.";
  }
  return ISSUES[code] ?? ISSUES.invalid;
}
