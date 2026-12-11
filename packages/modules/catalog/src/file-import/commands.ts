import {
  type Ctx,
  type Tx,
  command,
  conflict,
  notFound,
  query,
  validationFailed,
} from "@igs/kernel";
import { PERMISSIONS } from "@igs/rbac";
import { and, eq, inArray, lt } from "drizzle-orm";
import { z } from "zod";

import { CATALOG_AUDIT } from "../audit";
import { isUniqueViolation } from "../concurrency";
import { DEFAULT_EDITOR_VAT_CLASS, isMedicine } from "../domain";
import { productContent, productImports, products } from "../schema";
import {
  IMPORT_FIELDS,
  type ImportCandidate,
  type ImportMapping,
  MAX_IMPORT_FILE_BYTES,
  detectMapping,
  mapImportRows,
  mappingProblem,
  parseImportFile,
} from "./parse";
import {
  IMPORT_OPEN_RETENTION_MS,
  IMPORT_PREVIEW_TTL_MS,
  type ImportCounts,
  type ImportLocale,
  type ImportStatus,
  type PlanRow,
  countPlan,
} from "./plan";

/**
 * Catalogue file import commands (igs-pharma#276). Behind `catalog.products.manage` (the people who
 * may create products by hand: owner, content editor), so a file can do no more than the New
 * product form:
 *
 * - a new CNK becomes a `draft` in the general envelope (`general` / `general_sale` / 21 % VAT, no
 *   pharmacist review, no age limit). The import never activates a product and never sets a
 *   regulated field; the VAT rate a file gives is shown as a hint for a pharmacist;
 * - an existing product gets missing texts, a refreshed `file` text, and a GTIN when it has none;
 *   a `manual`, `medipim` or `sam` text is never overwritten; status and regulated fields never change;
 * - a medicine is never touched (a row that says it is one, or a CNK that is one): medicines come
 *   from SAM and a pharmacist;
 * - stock is never touched (a stock column is ignored; counts go through reconciliation, #166);
 * - prices are NOT written here: pricing is another module. The plan carries them and the
 *   back-office sets them with `setPrice` after applying (Omnibus history, idempotent per import).
 *
 * Start → preview (stored plan, nothing written) → apply (exactly the plan, one transaction, refused
 * as `catalog.import_stale` when a product changed since the preview) or discard. Each step is
 * audited with ids and counts only.
 */

const MANUAL_SOURCES = new Set(["manual", "medipim", "sam"]);
const LOCALES: readonly ImportLocale[] = ["nl", "fr", "de", "en"];

/** The values a product created from a file gets: the general envelope (what an editor may create). */
export const FILE_IMPORT_NEW_PRODUCT = {
  productType: "general",
  legalStatus: "general_sale",
  vatClass: DEFAULT_EDITOR_VAT_CLASS,
  requiresPharmacistReview: false,
  ageMin: null,
  coldChain: false,
} as const;

const mappingInput = z
  .object(
    Object.fromEntries(IMPORT_FIELDS.map((f) => [f, z.number().int().min(0).max(200).optional()])),
  )
  .strict()
  .refine(
    (m) => {
      const used = Object.values(m).filter((v) => v !== undefined);
      return new Set(used).size === used.length;
    },
    { message: "one field per column" },
  ) as unknown as z.ZodType<ImportMapping>;

/** Postgres refuses more than 65 535 parameters; stay far below. */
const CHUNK = 1_000;
const chunks = <T>(items: readonly T[]): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += CHUNK) out.push(items.slice(i, i + CHUNK));
  return out;
};

interface ExistingProduct {
  readonly id: string;
  readonly cnk: string;
  readonly gtin: string | null;
  readonly version: number;
  readonly productType: string;
  readonly legalStatus: string;
  readonly vatClass: string;
}

async function existingByCnk(tx: Tx, cnks: readonly string[]) {
  const out = new Map<string, ExistingProduct>();
  for (const part of chunks(cnks)) {
    const rows = await tx
      .select({
        id: products.id,
        cnk: products.cnk,
        gtin: products.gtin,
        version: products.version,
        productType: products.productType,
        legalStatus: products.legalStatus,
        vatClass: products.vatClass,
      })
      .from(products)
      .where(inArray(products.cnk, part));
    for (const row of rows) out.set(row.cnk, row);
  }
  return out;
}

async function contentOf(tx: Tx, productIds: readonly string[]) {
  const out = new Map<string, Map<string, { name: string; source: string }>>();
  for (const part of chunks(productIds)) {
    const rows = await tx
      .select({
        productId: productContent.productId,
        locale: productContent.locale,
        name: productContent.name,
        source: productContent.source,
      })
      .from(productContent)
      .where(inArray(productContent.productId, part));
    for (const row of rows) {
      const map = out.get(row.productId) ?? new Map();
      map.set(row.locale, { name: row.name, source: row.source });
      out.set(row.productId, map);
    }
  }
  return out;
}

/** GTIN → the product that has it, for the file's GTINs. */
async function gtinOwners(tx: Tx, gtins: readonly string[]) {
  const out = new Map<string, string>();
  for (const part of chunks(gtins)) {
    const rows = await tx
      .select({ id: products.id, gtin: products.gtin })
      .from(products)
      .where(inArray(products.gtin, part));
    for (const row of rows) if (row.gtin) out.set(row.gtin, row.id);
  }
  return out;
}

/** The plan: each mapped row resolved against the catalogue as it is now. */
async function buildPlan(tx: Tx, candidates: readonly ImportCandidate[]): Promise<PlanRow[]> {
  const valid = candidates.filter((c) => c.error === undefined);
  const existing = await existingByCnk(
    tx,
    valid.map((c) => c.cnk),
  );
  const content = await contentOf(
    tx,
    [...existing.values()].map((p) => p.id),
  );
  const owners = await gtinOwners(tx, [
    ...new Set(valid.flatMap((c) => (c.gtin === null ? [] : [c.gtin]))),
  ]);
  /** GTINs the plan already gives to a product (a file row earlier wins). */
  const planned = new Set<string>();

  return candidates.map((c): PlanRow => {
    const base = {
      line: c.line,
      cnk: c.cnk,
      gtin: null,
      names: {},
      textsKept: [],
      priceCents: c.priceCents,
      vatHint: null,
    };
    if (c.error !== undefined)
      return { ...base, outcome: "skip", reason: c.error, priceCents: null };
    const product = existing.get(c.cnk);
    if (product && isMedicine(product.productType, product.legalStatus)) {
      return {
        ...base,
        outcome: "skip",
        reason: "medicine_existing",
        productId: product.id,
        priceCents: null,
      };
    }
    const vatHint =
      c.vatHint !== null && c.vatHint !== (product?.vatClass ?? DEFAULT_EDITOR_VAT_CLASS)
        ? c.vatHint
        : null;

    let gtin: string | null = null;
    let gtinNote: "taken" | "kept" | undefined;
    if (c.gtin !== null) {
      if (product && product.gtin !== null) {
        if (product.gtin !== c.gtin) gtinNote = "kept";
      } else {
        const owner = owners.get(c.gtin);
        if ((owner !== undefined && owner !== product?.id) || planned.has(c.gtin))
          gtinNote = "taken";
        else {
          gtin = c.gtin;
          planned.add(c.gtin);
        }
      }
    }

    const before = product ? (content.get(product.id) ?? new Map()) : new Map();
    const names: Partial<Record<ImportLocale, string>> = {};
    const textsKept: ImportLocale[] = [];
    for (const locale of LOCALES) {
      const text = c.names[locale];
      if (text === undefined) continue;
      const current = before.get(locale);
      if (!current) names[locale] = text;
      else if (current.name === text) continue;
      else if (MANUAL_SOURCES.has(current.source)) textsKept.push(locale);
      else names[locale] = text;
    }
    const row = {
      ...base,
      gtin,
      ...(gtinNote ? { gtinNote } : {}),
      names,
      textsKept,
      vatHint,
    };
    if (!product) return { ...row, outcome: "create" };
    const changes = gtin !== null || Object.keys(names).length > 0;
    return {
      ...row,
      outcome: changes ? "update" : "unchanged",
      productId: product.id,
      expectedVersion: product.version,
    };
  });
}

interface Prepared {
  readonly headers: readonly string[];
  readonly mapping: ImportMapping;
  readonly rows: readonly PlanRow[];
  readonly counts: ImportCounts;
  readonly mappingProblem: string | null;
}

/** Parses the file and builds the plan; a file that cannot be read fails with its code. */
async function prepare(tx: Tx, text: string, mapping?: ImportMapping): Promise<Prepared> {
  const parsed = parseImportFile(text);
  if (!parsed.ok) throw validationFailed(parsed.error, [{ path: "file", code: parsed.error }]);
  const { headers } = parsed.file;
  const used = mapping ?? detectMapping(headers);
  if (Object.values(used).some((i) => i !== undefined && i >= headers.length)) {
    throw validationFailed("catalog.import_mapping_invalid", [
      { path: "mapping", code: "catalog.import_mapping_invalid" },
    ]);
  }
  const problem = mappingProblem(used);
  const rows = problem ? [] : await buildPlan(tx, mapImportRows(parsed.file, used));
  return { headers, mapping: used, rows, counts: countPlan(rows), mappingProblem: problem };
}

const startedOutput = z.object({ importId: z.uuid() });

const auditCounts = (counts: ImportCounts) => ({
  rows: counts.rows,
  create: counts.create,
  update: counts.update,
  unchanged: counts.unchanged,
  skip: counts.skip,
  prices: counts.prices,
});

/**
 * Uploads a file and previews it: the columns are mapped from the headers, every row is checked and
 * resolved against the catalogue, and the plan is stored. Nothing in the catalogue is written.
 * `text` is the file as text (the caller decodes the upload with `decodeImportFile`).
 * Also deletes open imports older than a day (nobody can apply them any more).
 */
export const startProductImport = command({
  name: "catalog.product_import.start",
  input: z.object({
    fileName: z.string().trim().min(1).max(200),
    text: z.string().max(MAX_IMPORT_FILE_BYTES),
  }),
  output: startedOutput,
  permission: PERMISSIONS.catalog.productsManage,
  async handler({ input, ctx }) {
    const text = input.text.replace(/^\uFEFF/, "");
    const prepared = await prepare(ctx.tx, text);
    await ctx.tx
      .delete(productImports)
      .where(
        and(
          eq(productImports.status, "open"),
          lt(productImports.createdAt, new Date(ctx.now.getTime() - IMPORT_OPEN_RETENTION_MS)),
        ),
      );
    const [row] = await ctx.tx
      .insert(productImports)
      .values({
        status: "open",
        fileName: input.fileName,
        fileText: text,
        headers: prepared.headers,
        mapping: prepared.mapping,
        rows: prepared.rows,
        counts: prepared.counts,
        startedByType: ctx.actor.type,
        startedById: ctx.actor.id,
        previewedAt: ctx.now,
        createdAt: ctx.now,
      })
      .returning({ id: productImports.id });
    const importId = (row as { id: string }).id;
    await ctx.audit.record({
      action: CATALOG_AUDIT.productImportStarted,
      entityType: "product_import",
      entityId: importId,
      data: { importId, ...auditCounts(prepared.counts) },
    });
    return { importId };
  },
});

async function lockImport(ctx: Ctx, importId: string) {
  const [row] = await ctx.tx
    .select()
    .from(productImports)
    .where(eq(productImports.id, importId))
    .for("update");
  if (!row) throw notFound("catalog.import_not_found");
  return row;
}

/**
 * Maps the columns again (or just previews again, e.g. after `catalog.import_stale`): rebuilds the
 * plan from the stored file against the catalogue as it is now. Only an open import.
 */
export const previewProductImport = command({
  name: "catalog.product_import.preview",
  input: z.object({ importId: z.uuid(), mapping: mappingInput.optional() }),
  output: startedOutput,
  permission: PERMISSIONS.catalog.productsManage,
  audit: "none",
  async handler({ input, ctx }) {
    const current = await lockImport(ctx, input.importId);
    if (current.status !== "open")
      throw conflict("catalog.import_closed", { status: current.status });
    const prepared = await prepare(ctx.tx, current.fileText, input.mapping ?? current.mapping);
    await ctx.tx
      .update(productImports)
      .set({
        mapping: prepared.mapping,
        rows: prepared.rows,
        counts: prepared.counts,
        previewedAt: ctx.now,
      })
      .where(eq(productImports.id, input.importId));
    return { importId: input.importId };
  },
});

const appliedOutput = z.object({
  importId: z.uuid(),
  created: z.number().int(),
  updated: z.number().int(),
  /** Rows with a price, and the product it is for (the back-office sets them with `setPrice`). */
  prices: z.array(z.object({ productId: z.uuid(), amountCents: z.number().int() })),
});

const STALE = "catalog.import_stale";

async function insertTexts(
  ctx: Ctx,
  productId: string,
  names: Partial<Record<ImportLocale, string>>,
) {
  for (const [locale, name] of Object.entries(names) as [ImportLocale, string][]) {
    const values = {
      name,
      source: "file",
      // an editor's text on a general product is approved by its author (as the product form does)
      approvedBy: ctx.actor.type === "user" ? ctx.actor.id : null,
      approvedAt: ctx.actor.type === "user" ? ctx.now : null,
      updatedAt: ctx.now,
    };
    await ctx.tx
      .insert(productContent)
      .values({ productId, locale, ...values, createdAt: ctx.now })
      .onConflictDoUpdate({
        target: [productContent.productId, productContent.locale],
        set: values,
        // never over a person's, Medipim's or SAM's text, even if one appeared after the preview
        setWhere: eq(productContent.source, "file"),
      });
  }
}

async function applyRow(ctx: Ctx, row: PlanRow): Promise<string | null> {
  if (row.outcome === "create") {
    let created: { id: string }[];
    try {
      created = await ctx.tx.transaction((sp) =>
        sp
          .insert(products)
          .values({
            cnk: row.cnk,
            gtin: row.gtin,
            status: "draft",
            ...FILE_IMPORT_NEW_PRODUCT,
          })
          .onConflictDoNothing({ target: products.cnk })
          .returning({ id: products.id }),
      );
    } catch (error) {
      if (isUniqueViolation(error, "products_gtin_unique"))
        throw conflict(STALE, { line: row.line });
      throw error;
    }
    const product = created[0];
    if (!product) throw conflict(STALE, { line: row.line }); // the CNK was created meanwhile
    await insertTexts(ctx, product.id, row.names);
    return product.id;
  }
  if (row.productId === undefined) return null;
  const [current] = await ctx.tx
    .select({ version: products.version, gtin: products.gtin })
    .from(products)
    .where(eq(products.id, row.productId))
    .for("update");
  if (!current || current.version !== row.expectedVersion)
    throw conflict(STALE, { line: row.line });
  if (row.outcome !== "update") return row.productId;
  await insertTexts(ctx, row.productId, row.names);
  try {
    await ctx.tx.transaction((sp) =>
      sp
        .update(products)
        .set({
          ...(row.gtin !== null && current.gtin === null ? { gtin: row.gtin } : {}),
          version: current.version + 1,
          updatedAt: ctx.now,
        })
        .where(eq(products.id, row.productId as string)),
    );
  } catch (error) {
    if (isUniqueViolation(error, "products_gtin_unique")) throw conflict(STALE, { line: row.line });
    throw error;
  }
  return row.productId;
}

/** The prices of an applied plan, now that every row has a product id. */
const pricesOf = (rows: readonly PlanRow[]) =>
  rows.flatMap((r) =>
    r.outcome !== "skip" && r.priceCents !== null && r.productId !== undefined
      ? [{ productId: r.productId, amountCents: r.priceCents }]
      : [],
  );

/**
 * Applies exactly the plan the preview stored, in one transaction: creates the new drafts and
 * updates the existing products. Refused, writing nothing, when the preview is older than an hour
 * (`catalog.import_expired`) or a product changed since it (`catalog.import_stale`): preview again.
 * Applying an applied import changes nothing and answers the same.
 */
export const applyProductImport = command({
  name: "catalog.product_import.apply",
  input: z.object({ importId: z.uuid() }),
  output: appliedOutput,
  permission: PERMISSIONS.catalog.productsManage,
  // audited when it applies; a repeat (already applied) writes nothing and records nothing
  audit: "none",
  async handler({ input, ctx }) {
    const current = await lockImport(ctx, input.importId);
    if (current.status === "applied") {
      return {
        importId: current.id,
        created: current.counts.create,
        updated: current.counts.update,
        prices: pricesOf(current.rows),
      };
    }
    if (current.status !== "open")
      throw conflict("catalog.import_closed", { status: current.status });
    if (current.rows.length === 0) throw conflict("catalog.import_nothing_to_apply");
    if (ctx.now.getTime() - current.previewedAt.getTime() > IMPORT_PREVIEW_TTL_MS) {
      throw conflict("catalog.import_expired");
    }
    const applied: PlanRow[] = [];
    for (const row of current.rows) {
      if (row.outcome === "skip") {
        applied.push(row);
        continue;
      }
      const productId = await applyRow(ctx, row);
      applied.push(productId === null ? row : { ...row, productId });
    }
    await ctx.tx
      .update(productImports)
      .set({
        status: "applied",
        rows: applied,
        fileText: "",
        endedByType: ctx.actor.type,
        endedById: ctx.actor.id,
        endedAt: ctx.now,
      })
      .where(eq(productImports.id, input.importId));
    await ctx.audit.record({
      action: CATALOG_AUDIT.productImportApplied,
      entityType: "product_import",
      entityId: input.importId,
      data: { importId: input.importId, ...auditCounts(current.counts) },
    });
    return {
      importId: input.importId,
      created: current.counts.create,
      updated: current.counts.update,
      prices: pricesOf(applied),
    };
  },
});

/** Ends an open import without writing anything to the catalogue. */
export const discardProductImport = command({
  name: "catalog.product_import.discard",
  input: z.object({ importId: z.uuid() }),
  output: startedOutput,
  permission: PERMISSIONS.catalog.productsManage,
  async handler({ input, ctx }) {
    const current = await lockImport(ctx, input.importId);
    if (current.status !== "open")
      throw conflict("catalog.import_closed", { status: current.status });
    await ctx.tx
      .update(productImports)
      .set({
        status: "discarded",
        fileText: "",
        endedByType: ctx.actor.type,
        endedById: ctx.actor.id,
        endedAt: ctx.now,
      })
      .where(eq(productImports.id, input.importId));
    await ctx.audit.record({
      action: CATALOG_AUDIT.productImportDiscarded,
      entityType: "product_import",
      entityId: input.importId,
      data: { importId: input.importId },
    });
    return { importId: input.importId };
  },
});

export interface ProductImportView {
  readonly id: string;
  readonly status: ImportStatus;
  readonly fileName: string;
  readonly headers: readonly string[];
  readonly mapping: ImportMapping;
  /** Set when the mapping lacks a required column (the plan is empty until it is fixed). */
  readonly mappingProblem: string | null;
  readonly rows: readonly PlanRow[];
  readonly counts: ImportCounts;
  readonly previewedAt: Date;
  /** Whether the preview is too old to apply (preview again). */
  readonly expired: boolean;
  readonly endedAt: Date | null;
}

/** One import with its plan, for the preview and report page. */
export const getProductImport = query({
  name: "catalog.product_import.get",
  input: z.object({ importId: z.uuid() }),
  permission: PERMISSIONS.catalog.productsManage,
  async handler({ input, ctx }): Promise<ProductImportView> {
    const [row] = await ctx.tx
      .select()
      .from(productImports)
      .where(eq(productImports.id, input.importId));
    if (!row) throw notFound("catalog.import_not_found");
    return {
      id: row.id,
      status: row.status as ImportStatus,
      fileName: row.fileName,
      headers: row.headers,
      mapping: row.mapping,
      mappingProblem: row.status === "open" ? mappingProblem(row.mapping) : null,
      rows: row.rows,
      counts: row.counts,
      previewedAt: row.previewedAt,
      expired:
        row.status === "open" &&
        ctx.now.getTime() - row.previewedAt.getTime() > IMPORT_PREVIEW_TTL_MS,
      endedAt: row.endedAt,
    };
  },
});
