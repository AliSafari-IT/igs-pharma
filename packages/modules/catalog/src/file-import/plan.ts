import type { ImportMapping, ImportRowError } from "./parse";

/**
 * The stored plan of a catalogue file import (igs-pharma#276): what applying will do, row by row.
 * Plain types and constants, shared by the schema (jsonb columns) and the commands.
 */

/** `open`: previewed, nothing written. `applied` and `discarded` are final. */
export const IMPORT_STATUSES = ["open", "applied", "discarded"] as const;
export type ImportStatus = (typeof IMPORT_STATUSES)[number];

/** How long an open preview may be applied; after that, preview again. */
export const IMPORT_PREVIEW_TTL_MS = 60 * 60 * 1000;
/** Open previews older than this are deleted by the next import (no job needed). */
export const IMPORT_OPEN_RETENTION_MS = 24 * 60 * 60 * 1000;

export type ImportLocale = "nl" | "fr" | "de" | "en";

/** Why a row is skipped, from the file (`ImportRowError`) or from the catalogue. */
export type ImportSkipReason =
  | ImportRowError
  /** The CNK is a medicine in the catalogue: its data comes from SAM and a pharmacist. */
  | "medicine_existing";

/** What happens to one row when the plan is applied. */
export type PlanOutcome = "create" | "update" | "unchanged" | "skip";

export interface PlanRow {
  readonly line: number;
  readonly cnk: string;
  readonly outcome: PlanOutcome;
  readonly reason?: ImportSkipReason;
  /** The existing product (`update`, `unchanged`, and a `skip` of an existing medicine). */
  readonly productId?: string;
  /** The product's version at preview; a different one at apply makes the plan stale. */
  readonly expectedVersion?: number;
  /** The GTIN to write (14 digits), or `null`: none to write. */
  readonly gtin: string | null;
  /** The file had a GTIN that is not written: another product has it, or the product keeps its own. */
  readonly gtinNote?: "taken" | "kept";
  /** The names to write, per locale (only those that change). */
  readonly names: Partial<Record<ImportLocale, string>>;
  /** Locales whose text differs in the file but is kept: a person's, Medipim's or SAM's text wins. */
  readonly textsKept: readonly ImportLocale[];
  /** The web price to set (cents, VAT included), or `null`. */
  readonly priceCents: number | null;
  /** The VAT rate the file gives, when it is not the product's: a pharmacist decides. */
  readonly vatHint: "BE_6" | "BE_21" | null;
}

/** How many rows end up in each outcome (and a few notes), for the page and the audit event. */
export interface ImportCounts {
  readonly rows: number;
  readonly create: number;
  readonly update: number;
  readonly unchanged: number;
  readonly skip: number;
  readonly prices: number;
  readonly vatHints: number;
  readonly textsKept: number;
  readonly gtinNotes: number;
}

export function countPlan(rows: readonly PlanRow[]): ImportCounts {
  const by = (outcome: PlanOutcome) => rows.filter((r) => r.outcome === outcome).length;
  const live = rows.filter((r) => r.outcome !== "skip");
  return {
    rows: rows.length,
    create: by("create"),
    update: by("update"),
    unchanged: by("unchanged"),
    skip: by("skip"),
    prices: live.filter((r) => r.priceCents !== null).length,
    vatHints: live.filter((r) => r.vatHint !== null).length,
    textsKept: live.filter((r) => r.textsKept.length > 0).length,
    gtinNotes: live.filter((r) => r.gtinNote !== undefined).length,
  };
}

/** What the page needs to show the file's columns and how they are mapped. */
export interface ImportColumns {
  readonly headers: readonly string[];
  readonly mapping: ImportMapping;
}
