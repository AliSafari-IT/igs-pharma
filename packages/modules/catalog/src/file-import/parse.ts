import { foldSearch, isValidCnk, normalizeGtin } from "../domain";

/**
 * The catalogue file import (igs-pharma#276), pure part: bytes → text → rows → mapped candidates.
 * No database, no clock. The commands (`./commands.ts`) resolve the candidates against the catalogue.
 *
 * A file is CSV, as wholesaler portals and pharmacy software export it: `;`, `,` or tab separated
 * (detected from the header line), optional quotes (`"` doubled inside), a BOM, CRLF line ends, UTF-8
 * or Windows-1252, a decimal comma in prices. The first non-empty line is the header.
 */

/** Largest file accepted, in bytes (a server action's body is capped at 1 MB). */
export const MAX_IMPORT_FILE_BYTES = 900_000;
/** Most data rows in one file. */
export const MAX_IMPORT_FILE_ROWS = 5_000;
/** Longest product name we store (the content commands' limit). */
export const IMPORT_NAME_MAX = 200;
/** Largest price accepted, in cents (pricing refuses more anyway). */
const MAX_PRICE_CENTS = 10_000_000;

/** What a column of the file can be mapped to. */
export const IMPORT_FIELDS = [
  "cnk",
  "gtin",
  "nameNl",
  "nameFr",
  "nameDe",
  "nameEn",
  "price",
  "vat",
  "productType",
] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];

/** Field → index of the file's column (0-based), or absent when nothing maps to it. */
export type ImportMapping = Partial<Record<ImportField, number>>;

/**
 * Header spellings (folded: lower case, no accents, letters and digits only) that map to a field, in
 * Dutch, French, German and English. The first column that matches wins.
 */
const HEADER_SYNONYMS: Readonly<Record<ImportField, readonly string[]>> = {
  cnk: ["cnk", "cnkcode", "codecnk", "cnknummer", "cnknr", "cnkno", "apbcode", "codeapb"],
  gtin: [
    "gtin",
    "ean",
    "ean13",
    "eancode",
    "codeean",
    "gtinean",
    "barcode",
    "streepjescode",
    "codebarre",
    "codebarres",
    "strichcode",
  ],
  nameNl: [
    "namenl",
    "naamnl",
    "naam",
    "benaming",
    "benamingnl",
    "omschrijving",
    "omschrijvingnl",
    "productnaam",
    "productnaamnl",
    "namedutch",
    "nl",
  ],
  nameFr: [
    "namefr",
    "nomfr",
    "nom",
    "denomination",
    "denominationfr",
    "libelle",
    "libellefr",
    "nomproduit",
    "namefrench",
    "fr",
  ],
  nameDe: ["namede", "bezeichnung", "bezeichnungde", "namegerman", "de"],
  nameEn: ["nameen", "name", "productname", "nameenglish", "en"],
  price: [
    "price",
    "prijs",
    "prix",
    "preis",
    "publicprice",
    "publieksprijs",
    "prixpublic",
    "verkoopprijs",
    "prixdevente",
    "retailprice",
    "pvp",
    "priceinclvat",
    "prijsinclbtw",
    "prixtvac",
  ],
  vat: [
    "vat",
    "btw",
    "tva",
    "mwst",
    "vatrate",
    "btwtarief",
    "btwpercentage",
    "tauxtva",
    "vatclass",
  ],
  productType: [
    "producttype",
    "type",
    "soort",
    "typeproduit",
    "productsoort",
    "categorie",
    "category",
    "kategorie",
  ],
};

/** Headers recognised as stock: never imported (stock goes through a count, igs-pharma#166). */
const STOCK_HEADERS = [
  "stock",
  "voorraad",
  "qty",
  "quantity",
  "aantal",
  "quantite",
  "onhand",
  "bestand",
  "lager",
];

const foldHeader = (header: string): string => foldSearch(header).replace(/[^a-z0-9]/g, "");

/** Whether this header names a stock quantity (shown as "ignored: stock" in the preview). */
export const isStockHeader = (header: string): boolean =>
  STOCK_HEADERS.includes(foldHeader(header));

/** The mapping guessed from the headers: each field takes the first column whose header matches. */
export function detectMapping(headers: readonly string[]): ImportMapping {
  const folded = headers.map(foldHeader);
  const taken = new Set<number>();
  const mapping: ImportMapping = {};
  for (const field of IMPORT_FIELDS) {
    const synonyms = HEADER_SYNONYMS[field];
    const index = folded.findIndex((h, i) => !taken.has(i) && synonyms.includes(h));
    if (index !== -1) {
      mapping[field] = index;
      taken.add(index);
    }
  }
  return mapping;
}

/**
 * The file's bytes as text: UTF-8 when the bytes are valid UTF-8 (a BOM is dropped), otherwise
 * Windows-1252 (what Excel on Windows writes for "CSV").
 */
export function decodeImportFile(bytes: Uint8Array): string {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder("windows-1252").decode(bytes);
  }
  return text.replace(/^﻿/, "");
}

export type ImportFileError =
  | "catalog.import_file_empty"
  | "catalog.import_file_too_large"
  | "catalog.import_too_many_rows"
  | "catalog.import_file_malformed";

/** A parsed file: the header and the data rows, each with its 1-based line number. */
export interface ParsedImportFile {
  readonly headers: readonly string[];
  readonly rows: readonly { readonly line: number; readonly cells: readonly string[] }[];
}

/** The separator of the header line: the most frequent of `;`, tab and `,` outside quotes. */
function detectSeparator(headerLine: string): string {
  const counts = new Map<string, number>([
    [";", 0],
    ["\t", 0],
    [",", 0],
  ]);
  let quoted = false;
  for (const char of headerLine) {
    if (char === '"') quoted = !quoted;
    else if (!quoted && counts.has(char)) counts.set(char, (counts.get(char) ?? 0) + 1);
  }
  let best = ";";
  for (const [sep, n] of counts) if (n > (counts.get(best) ?? 0)) best = sep;
  return best;
}

/**
 * Splits CSV text into records (RFC 4180 quoting; a quoted cell may hold the separator, quotes and
 * line breaks). Returns `null` when a quote is never closed.
 */
function splitRecords(text: string, separator: string): { line: number; cells: string[] }[] | null {
  const records: { line: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let recordLine = 1;
  for (let i = 0; i < text.length; i++) {
    const char = text[i] as string;
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else {
        if (char === "\n") line++;
        cell += char;
      }
    } else if (char === '"' && cell.trim() === "") {
      cell = "";
      quoted = true;
    } else if (char === separator) {
      cells.push(cell);
      cell = "";
    } else if (char === "\r" || char === "\n") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      cells.push(cell);
      records.push({ line: recordLine, cells });
      cells = [];
      cell = "";
      line++;
      recordLine = line;
    } else {
      cell += char;
    }
  }
  if (quoted) return null;
  if (cell !== "" || cells.length > 0) {
    cells.push(cell);
    records.push({ line: recordLine, cells });
  }
  return records;
}

/** Parses the file's text. Blank lines are skipped; the first non-blank line is the header. */
export function parseImportFile(
  text: string,
):
  | { readonly ok: true; readonly file: ParsedImportFile }
  | { readonly ok: false; readonly error: ImportFileError } {
  const firstLine = text.split(/\r\n|\n|\r/).find((l) => l.trim() !== "");
  if (firstLine === undefined) return { ok: false, error: "catalog.import_file_empty" };
  const records = splitRecords(text, detectSeparator(firstLine));
  if (records === null) return { ok: false, error: "catalog.import_file_malformed" };
  const nonBlank = records.filter((r) => r.cells.some((c) => c.trim() !== ""));
  const [header, ...rows] = nonBlank;
  if (!header) return { ok: false, error: "catalog.import_file_empty" };
  if (rows.length === 0) return { ok: false, error: "catalog.import_file_empty" };
  if (rows.length > MAX_IMPORT_FILE_ROWS)
    return { ok: false, error: "catalog.import_too_many_rows" };
  return {
    ok: true,
    file: {
      headers: header.cells.map((h) => h.trim()),
      rows: rows.map((r) => ({ line: r.line, cells: r.cells.map((c) => c.trim()) })),
    },
  };
}

/**
 * A price as staff and exports write it, VAT included → whole cents: `12,49`, `12.49`, `€ 12,49`,
 * `1.249,00`, `1,249.00`, `12`. `null` when it is not a positive amount with at most two decimals.
 */
export function parseImportPrice(value: string): number | null {
  let v = value.replace(/€|eur/gi, "").replace(/\s/g, "");
  if (v === "") return null;
  const lastComma = v.lastIndexOf(",");
  const lastDot = v.lastIndexOf(".");
  // the separator that comes last is the decimal one; the other groups thousands
  const decimal = lastComma > lastDot ? "," : ".";
  const grouping = decimal === "," ? "." : ",";
  v = v.split(grouping).join("");
  if (decimal === ",") v = v.replace(",", ".");
  if (!/^[0-9]+(\.[0-9]{1,2})?$/.test(v)) return null;
  const [whole, fraction = ""] = v.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return cents >= 1 && cents <= MAX_PRICE_CENTS ? cents : null;
}

/** The VAT rate a file gives (`6`, `6%`, `6,00`, `0.06`, `21`…), as a class; `null` when unclear. */
export function parseImportVat(value: string): "BE_6" | "BE_21" | null {
  const v = value.replace(/%|\s/g, "").replace(",", ".");
  if (v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  const rate = n < 1 ? Math.round(n * 100) : n;
  if (rate === 6) return "BE_6";
  if (rate === 21) return "BE_21";
  return null;
}

/** Words in a product-type column that mark a medicine (it must come from SAM, not a file). */
const MEDICINE_WORDS =
  /geneesmiddel|medicament|medicine|medication|arzneimittel|\botc\b|\brx\b|voorschrift|prescription/;

/** Whether a product-type cell says the row is a medicine. */
export const marksMedicine = (value: string): boolean => MEDICINE_WORDS.test(foldSearch(value));

/** Why a row of the file is not imported (before the catalogue is consulted). */
export const IMPORT_ROW_ERRORS = [
  "cnk_missing",
  "cnk_invalid",
  "cnk_duplicate",
  "name_nl_missing",
  "name_fr_missing",
  "name_too_long",
  "gtin_invalid",
  "price_invalid",
  "medicine",
] as const;
export type ImportRowError = (typeof IMPORT_ROW_ERRORS)[number];

/** One row of the file, mapped and checked; the catalogue decides what happens to it. */
export interface ImportCandidate {
  readonly line: number;
  readonly cnk: string;
  /** 14 digits, or `null` when the file has none. */
  readonly gtin: string | null;
  readonly names: {
    readonly nl?: string;
    readonly fr?: string;
    readonly de?: string;
    readonly en?: string;
  };
  /** VAT included; `null` when the file has no price for this row. */
  readonly priceCents: number | null;
  /** The VAT rate the file gives: a hint for the pharmacist, never stored on the product. */
  readonly vatHint: "BE_6" | "BE_21" | null;
  /** Set when the row cannot be imported at all. */
  readonly error?: ImportRowError;
}

/** Field mapping problems that stop the preview. */
export type MappingError =
  | "catalog.import_cnk_column_missing"
  | "catalog.import_name_column_missing";

/** Checks that the mapping has what a product needs: a CNK and the Dutch and French names. */
export function mappingProblem(mapping: ImportMapping): MappingError | null {
  if (mapping.cnk === undefined) return "catalog.import_cnk_column_missing";
  if (mapping.nameNl === undefined || mapping.nameFr === undefined)
    return "catalog.import_name_column_missing";
  return null;
}

/**
 * Maps every row through `mapping` and checks it on its own: CNK (7 digits; a leading zero lost by
 * a spreadsheet is put back), the Dutch and French names a product needs to go live, GTIN, price,
 * and the product-type column (a medicine is refused). A CNK that appears twice: the second and
 * later rows are refused.
 */
export function mapImportRows(file: ParsedImportFile, mapping: ImportMapping): ImportCandidate[] {
  const cell = (cells: readonly string[], field: ImportField): string => {
    const index = mapping[field];
    return index === undefined ? "" : (cells[index] ?? "").trim();
  };
  const seen = new Set<string>();
  return file.rows.map(({ line, cells }) => {
    const rawCnk = cell(cells, "cnk").replace(/[\s.-]/g, "");
    // a spreadsheet drops leading zeros: 6 digits or fewer are padded back to 7
    const cnk = /^[0-9]{1,6}$/.test(rawCnk) ? rawCnk.padStart(7, "0") : rawCnk;
    const names = {
      ...(cell(cells, "nameNl") ? { nl: cell(cells, "nameNl") } : {}),
      ...(cell(cells, "nameFr") ? { fr: cell(cells, "nameFr") } : {}),
      ...(cell(cells, "nameDe") ? { de: cell(cells, "nameDe") } : {}),
      ...(cell(cells, "nameEn") ? { en: cell(cells, "nameEn") } : {}),
    };
    const rawGtin = cell(cells, "gtin").replace(/\s/g, "");
    const gtin = rawGtin === "" ? null : normalizeGtin(rawGtin);
    const rawPrice = cell(cells, "price");
    const priceCents = rawPrice === "" ? null : parseImportPrice(rawPrice);
    const base = {
      line,
      cnk,
      gtin,
      names,
      priceCents,
      vatHint: parseImportVat(cell(cells, "vat")),
    };
    const error = ((): ImportRowError | undefined => {
      if (cnk === "") return "cnk_missing";
      if (!isValidCnk(cnk)) return "cnk_invalid";
      if (seen.has(cnk)) return "cnk_duplicate";
      seen.add(cnk);
      if (marksMedicine(cell(cells, "productType"))) return "medicine";
      if (!names.nl) return "name_nl_missing";
      if (!names.fr) return "name_fr_missing";
      if (Object.values(names).some((n) => n.length > IMPORT_NAME_MAX)) return "name_too_long";
      if (rawGtin !== "" && gtin === null) return "gtin_invalid";
      if (rawPrice !== "" && priceCents === null) return "price_invalid";
      return undefined;
    })();
    return error === undefined ? base : { ...base, error };
  });
}
