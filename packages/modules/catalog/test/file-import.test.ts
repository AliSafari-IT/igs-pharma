// Catalogue file import (igs-pharma#276) against real Postgres: preview writes nothing, apply writes
// exactly the plan, draft only, regulated fields and manual texts untouched, medicines skipped,
// stale and expired previews refused, applying twice changes nothing, audit counts only.
import { randomUUID } from "node:crypto";

import { type IsolatedDatabase, createIsolatedDatabase } from "@igs/db/testing";
import { type Actor, isDomainError } from "@igs/kernel";
import { type KernelTestHandles, configureKernelForTests } from "@igs/kernel/testing";
import { createAuditPort, registerAuditAction } from "@igs/module-audit";
import { loadRbacCatalogue } from "@igs/module-identity";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  applyProductImport,
  createProduct,
  createProductRegulated,
  discardProductImport,
  getProductImport,
  previewProductImport,
  registerAuditActions,
  startProductImport,
  updateProduct,
} from "../src";

let iso: IsolatedDatabase;
let kernel: KernelTestHandles;

beforeAll(async () => {
  iso = await createIsolatedDatabase();
  await loadRbacCatalogue(iso.db);
  registerAuditActions(registerAuditAction);
});
afterAll(async () => {
  await iso?.drop();
});
beforeEach(() => {
  kernel = configureKernelForTests({ db: iso.db, audit: createAuditPort() });
  kernel.clock.set(new Date());
});

const staff = (...roles: string[]): Actor => ({
  type: "user",
  id: randomUUID(),
  roles,
  kind: "staff",
  mfaVerified: true,
});
const editor = staff("content_editor");
const pharmacist = staff("pharmacist");

let nextCnk = 9_700_000;
const cnk = () => String(nextCnk++);

let nextGtin = 542_000_000_000;
function gtin(): { ean: string; stored: string } {
  const body = String(nextGtin++);
  let sum = 0;
  for (let i = body.length - 1, w = 3; i >= 0; i--, w = 4 - w) sum += Number(body[i]) * w;
  const ean = body + String((10 - (sum % 10)) % 10);
  return { ean, stored: ean.padStart(14, "0") };
}

const HEADER = "CNK;EAN;Naam;Nom;Prijs;BTW;Voorraad";
const line = (
  c: string,
  o: { ean?: string; nl?: string; fr?: string; price?: string; vat?: string } = {},
) =>
  [
    c,
    o.ean ?? "",
    o.nl ?? `Product ${c}`,
    o.fr ?? `Produit ${c}`,
    o.price ?? "",
    o.vat ?? "",
    "12",
  ].join(";");
const file = (...lines: string[]) => [HEADER, ...lines].join("\n");

const start = (text: string, actor: Actor = editor) =>
  startProductImport({ fileName: "export.csv", text }, actor);

const productByCnk = async (code: string) =>
  (
    await iso.sql<
      {
        id: string;
        status: string;
        version: number;
        gtin: string | null;
        product_type: string;
        legal_status: string;
        vat_class: string;
        requires_pharmacist_review: boolean;
      }[]
    >`SELECT id, status, version, gtin, product_type, legal_status, vat_class, requires_pharmacist_review
        FROM catalog.products WHERE cnk = ${code}`
  )[0];
const contentOf = async (productId: string) =>
  iso.sql<{ locale: string; name: string; source: string; approved_by: string | null }[]>`
    SELECT locale, name, source, approved_by FROM catalog.product_content
     WHERE product_id = ${productId} ORDER BY locale`;
const eventsOf = async (importId: string) =>
  iso.sql<{ action: string; data: Record<string, unknown> }[]>`
    SELECT action, data FROM audit.events WHERE entity_id = ${importId} ORDER BY seq`;

async function codeOf(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (error) {
    if (isDomainError(error)) return error.code;
    throw error;
  }
  return "ok";
}

const general = (code: string, names: { nl: string; fr: string }) => ({
  cnk: code,
  gtin: null,
  productType: "general" as const,
  legalStatus: "general_sale" as const,
  vatClass: "BE_21" as const,
  content: [
    { locale: "nl" as const, name: names.nl },
    { locale: "fr" as const, name: names.fr },
  ],
});

describe("product file import: preview", () => {
  it("stores a plan and writes no product", async () => {
    const a = cnk();
    const { importId } = await start(file(line(a, { price: "4,99" })));
    expect(await productByCnk(a)).toBeUndefined();
    const view = await getProductImport({ importId }, editor);
    expect(view.status).toBe("open");
    expect(view.mapping).toMatchObject({ cnk: 0, gtin: 1, nameNl: 2, nameFr: 3, price: 4, vat: 5 });
    expect(view.rows).toEqual([
      expect.objectContaining({ line: 2, cnk: a, outcome: "create", priceCents: 499 }),
    ]);
    expect(view.counts).toMatchObject({ rows: 1, create: 1, prices: 1 });
  });

  it("refuses an unreadable file and stores nothing", async () => {
    expect(await codeOf(() => start("CNK;Naam\n"))).toBe("catalog.import_file_empty");
  });

  it("keeps a file without the needed columns open, with an empty plan, until it is remapped", async () => {
    const a = cnk();
    const { importId } = await start(`Code;Omschrijving NL;Omschrijving FR\n${a};Zeep;Savon`);
    let view = await getProductImport({ importId }, editor);
    expect(view.mappingProblem).toBe("catalog.import_cnk_column_missing");
    expect(view.rows).toEqual([]);
    expect(await codeOf(() => applyProductImport({ importId }, editor))).toBe(
      "catalog.import_nothing_to_apply",
    );
    await previewProductImport({ importId, mapping: { cnk: 0, nameNl: 1, nameFr: 2 } }, editor);
    view = await getProductImport({ importId }, editor);
    expect(view.mappingProblem).toBeNull();
    expect(view.rows[0]).toMatchObject({
      cnk: a,
      outcome: "create",
      names: { nl: "Zeep", fr: "Savon" },
    });
  });

  it("is refused to a person who cannot create products", async () => {
    expect(await codeOf(() => start(file(line(cnk())), pharmacist))).toBe("kernel.forbidden");
  });
});

describe("product file import: apply", () => {
  it("creates drafts in the general envelope with file texts and the GTIN; never stock", async () => {
    const a = cnk();
    const g = gtin();
    const { importId } = await start(file(line(a, { ean: g.ean, vat: "6" })));
    const result = await applyProductImport({ importId }, editor);
    expect(result).toMatchObject({ created: 1, updated: 0, prices: [] });

    const product = await productByCnk(a);
    expect(product).toMatchObject({
      status: "draft",
      gtin: g.stored,
      product_type: "general",
      legal_status: "general_sale",
      vat_class: "BE_21", // the file's 6 % is a hint for a pharmacist, never stored
      requires_pharmacist_review: false,
    });
    const content = await contentOf(product?.id as string);
    expect(content).toEqual([
      { locale: "fr", name: `Produit ${a}`, source: "file", approved_by: editor.id },
      { locale: "nl", name: `Product ${a}`, source: "file", approved_by: editor.id },
    ]);
    const [stock] = await iso.sql<{ n: number }[]>`
      SELECT count(*)::int AS n FROM inventory.stock_movements WHERE product_id = ${product?.id as string}`;
    expect(stock?.n).toBe(0);

    const view = await getProductImport({ importId }, editor);
    expect(view.status).toBe("applied");
    expect(view.rows[0]?.vatHint).toBe("BE_6");
  });

  it("returns the prices with the product ids, for the back-office to set", async () => {
    const a = cnk();
    const { importId } = await start(file(line(a, { price: "12,49" })));
    const result = await applyProductImport({ importId }, editor);
    const product = await productByCnk(a);
    expect(result.prices).toEqual([{ productId: product?.id, amountCents: 1249 }]);
  });

  it("adds missing texts to an existing product, keeps the typed ones, bumps the version", async () => {
    const a = cnk();
    const { productId } = await createProduct(general(a, { nl: "Getypt", fr: "Tapé" }), editor);
    const before = await productByCnk(a);
    const text = `CNK;Naam;Nom;Name EN\n${a};Anders;Autre;Soap`;
    const { importId } = await start(text);
    const plan = await getProductImport({ importId }, editor);
    expect(plan.rows[0]).toMatchObject({
      outcome: "update",
      names: { en: "Soap" },
      textsKept: ["nl", "fr"],
    });
    await applyProductImport({ importId }, editor);
    const content = await contentOf(productId);
    expect(content.map((c) => [c.locale, c.name, c.source])).toEqual([
      ["en", "Soap", "file"],
      ["fr", "Tapé", "manual"],
      ["nl", "Getypt", "manual"],
    ]);
    expect((await productByCnk(a))?.version).toBe((before?.version ?? 0) + 1);
  });

  it("marks a product whose texts match as unchanged and writes nothing", async () => {
    const a = cnk();
    await createProduct(general(a, { nl: `Product ${a}`, fr: `Produit ${a}` }), editor);
    const before = await productByCnk(a);
    const { importId } = await start(file(line(a)));
    const plan = await getProductImport({ importId }, editor);
    expect(plan.rows[0]?.outcome).toBe("unchanged");
    await applyProductImport({ importId }, editor);
    expect((await productByCnk(a))?.version).toBe(before?.version);
  });

  it("never touches a medicine: a CNK that is one, or a row that says it is one", async () => {
    const a = cnk();
    await createProductRegulated(
      {
        ...general(a, { nl: "Siroop", fr: "Sirop" }),
        productType: "otc_medicine",
        legalStatus: "otc",
        vatClass: "BE_6",
      },
      pharmacist,
    );
    const b = cnk();
    const text = `CNK;Naam;Nom;Type\n${a};Ander;Autre;\n${b};Pil;Pilule;Geneesmiddel`;
    const { importId } = await start(text);
    const plan = await getProductImport({ importId }, editor);
    expect(plan.rows.map((r) => [r.outcome, r.reason])).toEqual([
      ["skip", "medicine_existing"],
      ["skip", "medicine"],
    ]);
    expect(await codeOf(() => applyProductImport({ importId }, editor))).toBe("ok");
    expect(await productByCnk(b)).toBeUndefined();
    expect((await contentOf((await productByCnk(a))?.id as string)).map((c) => c.name)).toEqual([
      "Sirop",
      "Siroop",
    ]);
  });

  it("leaves out a GTIN another product has, and a second row with the same GTIN", async () => {
    const g = gtin();
    const owner = cnk();
    await createProduct({ ...general(owner, { nl: "A", fr: "A" }), gtin: g.ean }, editor);
    const h = gtin();
    const [x, y, z] = [cnk(), cnk(), cnk()];
    const { importId } = await start(
      file(line(x, { ean: g.ean }), line(y, { ean: h.ean }), line(z, { ean: h.ean })),
    );
    const plan = await getProductImport({ importId }, editor);
    expect(plan.rows.map((r) => [r.gtin, r.gtinNote])).toEqual([
      [null, "taken"],
      [h.stored, undefined],
      [null, "taken"],
    ]);
    await applyProductImport({ importId }, editor);
    expect((await productByCnk(y))?.gtin).toBe(h.stored);
    expect((await productByCnk(z))?.gtin).toBeNull();
  });

  it("refuses a stale preview, writing nothing, and applies after previewing again", async () => {
    const a = cnk();
    const b = cnk();
    const { productId, version } = await createProduct(general(a, { nl: "N", fr: "F" }), editor);
    const { importId } = await start(`CNK;Naam;Nom;Name EN\n${a};N;F;Soap\n${b};Nieuw;Nouveau;New`);
    await updateProduct(
      { productId, expectedVersion: version, ...general(a, { nl: "N2", fr: "F" }) },
      editor,
    );
    expect(await codeOf(() => applyProductImport({ importId }, editor))).toBe(
      "catalog.import_stale",
    );
    expect(await productByCnk(b)).toBeUndefined(); // all or nothing
    expect((await getProductImport({ importId }, editor)).status).toBe("open");

    await previewProductImport({ importId }, editor);
    expect(await codeOf(() => applyProductImport({ importId }, editor))).toBe("ok");
    expect(await productByCnk(b)).toBeDefined();
  });

  it("refuses a preview older than an hour", async () => {
    const { importId } = await start(file(line(cnk())));
    kernel.clock.advance(61 * 60 * 1000);
    expect(await codeOf(() => applyProductImport({ importId }, editor))).toBe(
      "catalog.import_expired",
    );
    expect((await getProductImport({ importId }, editor)).expired).toBe(true);
  });

  it("applying twice changes nothing and answers the same", async () => {
    const a = cnk();
    const { importId } = await start(file(line(a, { price: "3" })));
    const first = await applyProductImport({ importId }, editor);
    const version = (await productByCnk(a))?.version;
    const second = await applyProductImport({ importId }, editor);
    expect(second).toEqual(first);
    expect((await productByCnk(a))?.version).toBe(version);
    expect((await eventsOf(importId)).map((e) => e.action)).toEqual([
      "catalog.product_import.started",
      "catalog.product_import.applied",
    ]);
  });

  it("audits ids and counts only, and empties the stored file once applied", async () => {
    const a = cnk();
    const { importId } = await start(file(line(a, { nl: "Geheime naam" })));
    await applyProductImport({ importId }, editor);
    const events = await eventsOf(importId);
    expect(events[1]?.data).toEqual({
      importId,
      rows: 1,
      create: 1,
      update: 0,
      unchanged: 0,
      skip: 0,
      prices: 0,
    });
    expect(JSON.stringify(events)).not.toMatch(/Geheime|97\d{5}/);
    const [stored] = await iso.sql<{ file_text: string }[]>`
      SELECT file_text FROM catalog.product_imports WHERE id = ${importId}`;
    expect(stored?.file_text).toBe("");
  });
});

describe("product file import: discard", () => {
  it("ends the import without writing, and it can no longer be applied", async () => {
    const a = cnk();
    const { importId } = await start(file(line(a)));
    await discardProductImport({ importId }, editor);
    expect(await codeOf(() => applyProductImport({ importId }, editor))).toBe(
      "catalog.import_closed",
    );
    expect(await productByCnk(a)).toBeUndefined();
  });
});
