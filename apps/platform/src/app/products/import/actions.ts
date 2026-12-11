"use server";

import { isDomainError } from "@igs/kernel";
import {
  IMPORT_FIELDS,
  type ImportMapping,
  MAX_IMPORT_FILE_BYTES,
  applyProductImport,
  decodeImportFile,
  discardProductImport,
  previewProductImport,
  startProductImport,
} from "@igs/module-catalog";
import { currentPrices, setPrice } from "@igs/module-pricing";
import { PERMISSIONS, hasPermission } from "@igs/rbac";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requestOrigin, requireStaffActor } from "../../../server/actor";
import { ensureKernelConfigured } from "../../../server/kernel";

/** What the import forms show after a refusal (a code; the page maps it to text). */
export interface ImportFormState {
  readonly error?: string;
}

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

const CSV_NAME = /\.(csv|txt|tsv)$/i;

/** Uploads a catalogue file (igs-pharma#276) and opens its preview. Writes no product. */
export async function uploadImport(
  _previous: ImportFormState,
  form: FormData,
): Promise<ImportFormState> {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "catalog.import_file_missing" };
  if (!CSV_NAME.test(file.name)) return { error: "catalog.import_file_type" };
  if (file.size > MAX_IMPORT_FILE_BYTES) return { error: "catalog.import_file_too_large" };
  const fileText = decodeImportFile(new Uint8Array(await file.arrayBuffer()));
  let importId: string;
  try {
    ({ importId } = await startProductImport({ fileName: file.name, text: fileText }, actor, {
      origin: await requestOrigin(),
    }));
  } catch (error) {
    if (!isDomainError(error)) throw error;
    return { error: error.code };
  }
  redirect(`/products/import/${importId}`);
}

/** The mapping form: one select per field, holding a column index or "" (not in the file). */
function mappingOf(form: FormData): ImportMapping {
  const mapping: ImportMapping = {};
  for (const field of IMPORT_FIELDS) {
    const value = text(form, `map.${field}`);
    if (/^[0-9]{1,3}$/.test(value)) mapping[field] = Number(value);
  }
  return mapping;
}

/** Maps the columns again (or previews again with the same mapping, after a refusal). */
export async function remapImport(
  _previous: ImportFormState,
  form: FormData,
): Promise<ImportFormState> {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const importId = text(form, "importId");
  const keep = form.get("keepMapping") === "1";
  try {
    await previewProductImport(
      keep ? { importId } : { importId, mapping: mappingOf(form) },
      actor,
      { origin: await requestOrigin() },
    );
  } catch (error) {
    if (!isDomainError(error)) throw error;
    return { error: error.code };
  }
  revalidatePath(`/products/import/${importId}`);
  redirect(`/products/import/${encodeURIComponent(importId)}?done=previewed`);
}

/**
 * Sets the prices the file gives, after the products are written: through `setPrice` (Omnibus
 * history), only where the price differs from the current one, with one idempotency key per import
 * and product, so applying twice never writes a price twice.
 */
async function setImportPrices(
  importId: string,
  prices: readonly { productId: string; amountCents: number }[],
  actor: Awaited<ReturnType<typeof requireStaffActor>>,
): Promise<{ set: number; failed: number }> {
  const origin = await requestOrigin();
  let set = 0;
  let failed = 0;
  for (let i = 0; i < prices.length; i += 100) {
    const part = prices.slice(i, i + 100);
    const current = new Map(
      (await currentPrices({ productIds: part.map((p) => p.productId) }, actor)).map((c) => [
        c.productId,
        c.amountCents,
      ]),
    );
    for (const price of part) {
      if (current.get(price.productId) === price.amountCents) continue;
      try {
        await setPrice(
          {
            productId: price.productId,
            amountCents: price.amountCents,
            reason: "Product file import",
          },
          actor,
          { origin, idempotencyKey: `product-import:${importId}:${price.productId}` },
        );
        set++;
      } catch (error) {
        if (!isDomainError(error)) throw error;
        failed++;
      }
    }
  }
  return { set, failed };
}

/** Applies the preview, then sets the file's prices (when this person may set prices). */
export async function applyImport(
  _previous: ImportFormState,
  form: FormData,
): Promise<ImportFormState> {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const importId = text(form, "importId");
  let prices: readonly { productId: string; amountCents: number }[];
  try {
    ({ prices } = await applyProductImport({ importId }, actor, {
      origin: await requestOrigin(),
    }));
  } catch (error) {
    if (!isDomainError(error)) throw error;
    return { error: error.code };
  }
  const query = new URLSearchParams({ done: "applied" });
  if (prices.length > 0) {
    if (hasPermission(actor.roles, PERMISSIONS.pricing.priceManage)) {
      const result = await setImportPrices(importId, prices, actor);
      query.set("pricesSet", String(result.set));
      if (result.failed > 0) query.set("pricesFailed", String(result.failed));
    } else {
      query.set("pricesSkipped", String(prices.length));
    }
  }
  revalidatePath("/products");
  revalidatePath(`/products/import/${importId}`);
  redirect(`/products/import/${encodeURIComponent(importId)}?${query}`);
}

/** Ends an open import without writing anything. */
export async function discardImport(
  _previous: ImportFormState,
  form: FormData,
): Promise<ImportFormState> {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const importId = text(form, "importId");
  try {
    await discardProductImport({ importId }, actor, { origin: await requestOrigin() });
  } catch (error) {
    if (!isDomainError(error)) throw error;
    return { error: error.code };
  }
  revalidatePath(`/products/import/${importId}`);
  redirect(`/products/import/${encodeURIComponent(importId)}?done=discarded`);
}
