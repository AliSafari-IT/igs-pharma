import type { ImportField, ImportSkipReason, PlanOutcome } from "@igs/module-catalog";

/** The English text staff see on the catalogue file import (igs-pharma#276). */

export const IMPORT_FIELD_LABELS: Record<ImportField, string> = {
  cnk: "CNK",
  gtin: "Barcode (GTIN / EAN)",
  nameNl: "Name (Dutch)",
  nameFr: "Name (French)",
  nameDe: "Name (German)",
  nameEn: "Name (English)",
  price: "Web price (VAT included)",
  vat: "VAT rate (a hint for the pharmacist)",
  productType: "Product type (to leave out medicines)",
};

export const OUTCOME_LABELS: Record<PlanOutcome, string> = {
  create: "New draft",
  update: "Update",
  unchanged: "No change",
  skip: "Skipped",
};

export const OUTCOME_BADGE: Record<PlanOutcome, "success" | "primary" | "neutral" | "amber"> = {
  create: "success",
  update: "primary",
  unchanged: "neutral",
  skip: "amber",
};

export const SKIP_LABELS: Record<ImportSkipReason, string> = {
  cnk_missing: "No CNK",
  cnk_invalid: "The CNK is not 7 digits",
  cnk_duplicate: "This CNK is already on an earlier line",
  name_nl_missing: "No Dutch name",
  name_fr_missing: "No French name",
  name_too_long: "A name is longer than 200 characters",
  gtin_invalid: "The barcode number is not valid",
  price_invalid: "The price is not an amount in euros",
  medicine: "The file says it's a medicine: medicines come from SAM and a pharmacist",
  medicine_existing: "This CNK is a medicine: medicines come from SAM and a pharmacist",
};

const ERRORS: Record<string, string> = {
  "catalog.import_file_missing": "Choose a CSV file.",
  "catalog.import_file_empty": "The file has no product lines under its header line.",
  "catalog.import_file_too_large": "The file is larger than 900 KB. Split it into smaller files.",
  "catalog.import_too_many_rows":
    "The file has more than 5,000 lines. Split it into smaller files.",
  "catalog.import_file_malformed":
    "The file can't be read: a quote (\") is opened and never closed. Save it again as CSV.",
  "catalog.import_file_type":
    "Only CSV files can be imported for now. In Excel, use File → Save as → CSV (semicolon separated).",
  "catalog.import_mapping_invalid": "That column mapping doesn't fit the file. Reload the page.",
  "catalog.import_cnk_column_missing": "Choose which column holds the CNK.",
  "catalog.import_name_column_missing":
    "Choose which columns hold the Dutch and the French name: a product needs both.",
  "catalog.import_not_found": "This import no longer exists. Upload the file again.",
  "catalog.import_closed": "This import is already applied or discarded.",
  "catalog.import_expired": "This preview is more than an hour old. Preview it again, then apply.",
  "catalog.import_stale":
    "Products changed since this preview. Nothing was imported. Preview it again, then apply.",
  "catalog.import_nothing_to_apply": "There is nothing to import: fix the column mapping first.",
  "kernel.forbidden": "You don't have permission to import products.",
  "kernel.mfa_required": "Confirm your 2-step login first.",
  "kernel.validation_failed": "Some values are not filled in correctly.",
};

export const importErrorMessage = (code: string | undefined) =>
  (code && Object.hasOwn(ERRORS, code) && ERRORS[code]) || "That didn't work. Try again.";
