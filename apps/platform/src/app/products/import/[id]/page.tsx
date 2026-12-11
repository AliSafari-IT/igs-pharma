import { isDomainError } from "@igs/kernel";
import {
  type PlanOutcome,
  type PlanRow,
  type ProductImportView,
  getProductImport,
  isStockHeader,
} from "@igs/module-catalog";
import { Alert, Badge, Container, Link, Stack } from "@igs/ui";

import { ImportActions, ImportMappingForm } from "../../../../components/import-forms";
import {
  OUTCOME_BADGE,
  OUTCOME_LABELS,
  SKIP_LABELS,
  importErrorMessage,
} from "../../../../components/import-labels";
import { PageHeader } from "../../../../components/page-header";
import { BACK_OFFICE_LOCALE, formatEuros } from "../../../../components/price-labels";
import {
  ResponsiveTable,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../../../components/responsive-table";
import { requireStaffActor } from "../../../../server/actor";
import { ensureKernelConfigured } from "../../../../server/kernel";

export const metadata = { title: "Product import · IGS-Pharma Platform" };

interface Props {
  readonly params: Promise<{ id: string }>;
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const count = (value: string | undefined) => (value && /^[0-9]+$/.test(value) ? Number(value) : 0);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Rows shown at most; the counts above the table cover the whole file. */
const MAX_ROWS_SHOWN = 500;

const moment = new Intl.DateTimeFormat(BACK_OFFICE_LOCALE, {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Brussels",
});

const FILTERS: readonly { key: string; label: string; outcomes: readonly PlanOutcome[] }[] = [
  { key: "changes", label: "Changes", outcomes: ["create", "update"] },
  { key: "skip", label: "Skipped", outcomes: ["skip"] },
  { key: "all", label: "All lines", outcomes: ["create", "update", "unchanged", "skip"] },
];

const LOCALE_NAMES = { nl: "Dutch", fr: "French", de: "German", en: "English" } as const;

/** What the row will do or did, besides its outcome, in a few words. */
function notes(row: PlanRow): string[] {
  const out: string[] = [];
  if (row.reason) out.push(SKIP_LABELS[row.reason]);
  const names = Object.keys(row.names) as (keyof typeof LOCALE_NAMES)[];
  if (row.outcome === "update" && names.length > 0)
    out.push(`Adds or updates the ${names.map((l) => LOCALE_NAMES[l]).join(", ")} name`);
  if (row.outcome !== "skip" && row.gtin !== null) out.push("Adds the barcode");
  if (row.textsKept.length > 0)
    out.push(
      `Keeps the ${row.textsKept.map((l) => LOCALE_NAMES[l]).join(", ")} name typed in the back-office`,
    );
  if (row.gtinNote === "taken") out.push("Barcode left out: another product has it");
  if (row.gtinNote === "kept") out.push("Keeps its own barcode");
  if (row.vatHint !== null)
    out.push(`File says VAT ${row.vatHint === "BE_6" ? "6 %" : "21 %"}: ask a pharmacist`);
  return out;
}

/**
 * One product file import (igs-pharma#276): the column mapping, what each line will do, and the
 * buttons to apply, preview again or discard. After applying it is the record of what happened.
 */
export default async function ProductImportPage({ params, searchParams }: Props) {
  const actor = await requireStaffActor();
  await ensureKernelConfigured();
  const { id } = await params;
  const query = await searchParams;
  const done = first(query["done"]);
  const filter = FILTERS.find((f) => f.key === first(query["show"])) ?? FILTERS[0];

  let view: ProductImportView | null = null;
  let error: string | null = null;
  if (!UUID.test(id)) error = "catalog.import_not_found";
  else {
    try {
      view = await getProductImport({ importId: id }, actor);
    } catch (e) {
      if (!isDomainError(e)) throw e;
      error = e.code;
    }
  }
  if (!view) {
    return (
      <Container asChild size="lg">
        <main className="py-10">
          <Stack gap={6}>
            <Link href="/products/import">Back to import</Link>
            <Alert variant="error" title="You can't see this import">
              {importErrorMessage(error ?? "kernel.forbidden")}
            </Alert>
          </Stack>
        </main>
      </Container>
    );
  }

  const { counts } = view;
  const writes = counts.create + counts.update;
  const shownFilter = filter ?? FILTERS[0];
  const matching = view.rows.filter((r) => shownFilter?.outcomes.includes(r.outcome));
  const shown = matching.slice(0, MAX_ROWS_SHOWN);
  const stockColumns = view.headers.flatMap((h, i) => (isStockHeader(h) ? [i] : []));
  const pricesSet = count(first(query["pricesSet"]));
  const pricesFailed = count(first(query["pricesFailed"]));
  const pricesSkipped = count(first(query["pricesSkipped"]));
  const open = view.status === "open";

  return (
    <Container asChild size="lg">
      <main className="py-10 [overflow-wrap:anywhere]">
        <Stack gap={6}>
          <Link href="/products">Back to products</Link>
          <PageHeader
            title="Product import"
            description={`${view.fileName}, previewed ${moment.format(view.previewedAt)}.`}
          />

          {done === "applied" ? (
            <Alert variant="success" title="The file is imported" data-testid="import-applied">
              {plural(counts.create, "new draft product")}, {plural(counts.update, "product")}{" "}
              updated.
              {pricesSet > 0 ? ` ${plural(pricesSet, "price")} set.` : ""}
              {pricesFailed > 0 ? ` ${plural(pricesFailed, "price")} could not be set.` : ""}
              {pricesSkipped > 0
                ? ` The ${plural(pricesSkipped, "price")} in the file were not set: you can't change prices.`
                : ""}{" "}
              <Link href="/products">See the products</Link>
            </Alert>
          ) : null}
          {done === "discarded" ? (
            <Alert variant="info" title="The import is discarded">
              Nothing changed.
            </Alert>
          ) : null}
          {done === "previewed" ? (
            <Alert variant="info" title="The preview is up to date">
              It shows the file against the catalogue as it is now.
            </Alert>
          ) : null}

          <p data-testid="import-status">
            <Badge
              variant={
                view.status === "applied"
                  ? "success"
                  : view.status === "discarded"
                    ? "neutral"
                    : "amber"
              }
            >
              {view.status === "applied"
                ? "Applied"
                : view.status === "discarded"
                  ? "Discarded"
                  : "Preview: nothing has changed yet"}
            </Badge>
          </p>

          {open ? (
            <section aria-labelledby="mapping-heading" className="flex flex-col gap-3">
              <h2 id="mapping-heading" className="font-serif text-xl">
                Columns
              </h2>
              <p className="text-sm">
                Which column of the file holds what. They were guessed from the column names; change
                them if a guess is wrong.
              </p>
              {view.mappingProblem ? (
                <Alert
                  variant="error"
                  title="Some columns are missing"
                  data-testid="import-mapping-problem"
                >
                  {importErrorMessage(view.mappingProblem)}
                </Alert>
              ) : null}
              <ImportMappingForm
                importId={view.id}
                headers={view.headers}
                mapping={view.mapping}
                stockColumns={stockColumns}
              />
            </section>
          ) : null}

          {!view.mappingProblem ? (
            <section aria-labelledby="plan-heading" className="flex flex-col gap-3">
              <h2 id="plan-heading" className="font-serif text-xl">
                {open ? "What the import will do" : "What the import did"}
              </h2>
              <ul className="flex flex-wrap gap-2" data-testid="import-counts">
                <li>
                  <Badge variant="success">{plural(counts.create, "new draft")}</Badge>
                </li>
                <li>
                  <Badge variant="primary">{plural(counts.update, "update")}</Badge>
                </li>
                <li>
                  <Badge variant="neutral">{counts.unchanged} without change</Badge>
                </li>
                <li>
                  <Badge variant="amber">{counts.skip} skipped</Badge>
                </li>
                {counts.prices > 0 ? (
                  <li>
                    <Badge variant="neutral">{plural(counts.prices, "price")} in the file</Badge>
                  </li>
                ) : null}
              </ul>
              {counts.vatHints > 0 ? (
                <Alert variant="info" title="VAT for a pharmacist to check">
                  For {plural(counts.vatHints, "product")} the file gives another VAT rate than the
                  product has (a new product gets 21 %). A pharmacist sets the VAT on the product
                  page.
                </Alert>
              ) : null}
              {open && view.expired ? (
                <Alert variant="error" title="This preview is more than an hour old">
                  Preview it again before you apply it.
                </Alert>
              ) : null}

              <nav aria-label="Show lines" className="flex flex-wrap gap-3 text-sm">
                {FILTERS.map((f) =>
                  f.key === shownFilter?.key ? (
                    <strong key={f.key} aria-current="page">
                      {f.label}
                    </strong>
                  ) : (
                    <Link key={f.key} href={`/products/import/${view.id}?show=${f.key}`}>
                      {f.label}
                    </Link>
                  ),
                )}
              </nav>
              {matching.length === 0 ? (
                <p className="text-sm text-[var(--color-text-subtle)]">No lines here.</p>
              ) : (
                <ResponsiveTable>
                  <caption className="sr-only">Lines of the file</caption>
                  <TableHead>
                    <TableRow className="border-b border-[var(--color-border-strong)]">
                      <TableHeader
                        scope="col"
                        className="whitespace-nowrap py-2 pr-4 text-right font-semibold"
                      >
                        Line
                      </TableHeader>
                      <TableHeader
                        scope="col"
                        className="whitespace-nowrap py-2 pr-4 font-semibold"
                      >
                        CNK
                      </TableHeader>
                      <TableHeader
                        scope="col"
                        className="whitespace-nowrap py-2 pr-4 font-semibold"
                      >
                        Result
                      </TableHeader>
                      <TableHeader
                        scope="col"
                        className="whitespace-nowrap py-2 pr-4 text-right font-semibold"
                      >
                        Price
                      </TableHeader>
                      <TableHeader scope="col" className="py-2 font-semibold">
                        Notes
                      </TableHeader>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {shown.map((row) => (
                      <TableRow key={row.line} className="border-b border-[var(--color-border)]">
                        <TableCell
                          label="Line"
                          className="whitespace-nowrap py-2 pr-4 text-right tabular-nums"
                        >
                          {row.line}
                        </TableCell>
                        <TableCell label="CNK" className="whitespace-nowrap py-2 pr-4">
                          {row.productId && row.outcome !== "skip" ? (
                            <Link href={`/products/${row.productId}`}>
                              <code>{row.cnk}</code>
                            </Link>
                          ) : (
                            <code>{row.cnk || "—"}</code>
                          )}
                        </TableCell>
                        <TableCell label="Result" className="whitespace-nowrap py-2 pr-4">
                          <Badge variant={OUTCOME_BADGE[row.outcome]}>
                            {OUTCOME_LABELS[row.outcome]}
                          </Badge>
                        </TableCell>
                        <TableCell
                          label="Price"
                          className="whitespace-nowrap py-2 pr-4 text-right tabular-nums"
                        >
                          {row.priceCents !== null ? formatEuros(row.priceCents) : "—"}
                        </TableCell>
                        <TableCell label="Notes" className="py-2 text-sm">
                          {notes(row).join(". ") || "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </ResponsiveTable>
              )}
              {matching.length > shown.length ? (
                <p className="text-sm text-[var(--color-text-subtle)]">
                  Showing the first {MAX_ROWS_SHOWN} of {matching.length} lines.
                </p>
              ) : null}
            </section>
          ) : null}

          {open ? (
            <ImportActions
              importId={view.id}
              canApply={!view.expired && !view.mappingProblem && view.rows.length > 0}
              writes={writes}
            />
          ) : null}
        </Stack>
      </main>
    </Container>
  );
}
