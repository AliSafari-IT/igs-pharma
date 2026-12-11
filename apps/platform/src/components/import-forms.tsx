"use client";

import type { ImportField, ImportMapping } from "@igs/module-catalog";
import { Alert, Button, FieldError, Label, Select } from "@igs/ui";
import { useActionState, useId } from "react";

import {
  applyImport,
  discardImport,
  remapImport,
  uploadImport,
} from "../app/products/import/actions";
import { IMPORT_FIELD_LABELS, importErrorMessage } from "./import-labels";

/** The fields in the order the labels list them (a client file imports no catalog code). */
const FIELDS = Object.keys(IMPORT_FIELD_LABELS) as ImportField[];

/** The upload of a catalogue file (igs-pharma#276): opens its preview; writes no product. */
export function ImportUpload() {
  const [state, action, pending] = useActionState(uploadImport, {});
  const id = useId();
  return (
    <form action={action} className="flex flex-wrap items-end gap-3" data-testid="import-upload">
      <div className="flex min-w-64 flex-col gap-1.5">
        <Label htmlFor={`${id}-file`} required>
          Product file (CSV)
        </Label>
        <input
          id={`${id}-file`}
          name="file"
          type="file"
          accept=".csv,.txt,.tsv,text/csv,text/plain"
          required
          aria-invalid={state.error ? true : undefined}
          aria-describedby={state.error ? `${id}-file-error` : undefined}
        />
        {state.error ? (
          <FieldError id={`${id}-file-error`}>{importErrorMessage(state.error)}</FieldError>
        ) : null}
      </div>
      <Button type="submit" loading={pending}>
        Preview the import
      </Button>
    </form>
  );
}

/** Which column of the file feeds which field; saving rebuilds the preview. */
export function ImportMappingForm({
  importId,
  headers,
  mapping,
  stockColumns,
}: {
  readonly importId: string;
  readonly headers: readonly string[];
  readonly mapping: ImportMapping;
  /** Column indexes recognised as stock: shown as ignored. */
  readonly stockColumns: readonly number[];
}) {
  const [state, action, pending] = useActionState(remapImport, {});
  const id = useId();
  return (
    <form action={action} className="flex flex-col gap-4" data-testid="import-mapping">
      <input type="hidden" name="importId" value={importId} />
      {state.error ? (
        <Alert variant="error" title="The preview was not updated">
          {importErrorMessage(state.error)}
        </Alert>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        {FIELDS.map((field) => (
          <div key={field} className="flex flex-col gap-1.5">
            <Label
              htmlFor={`${id}-${field}`}
              required={field === "cnk" || field === "nameNl" || field === "nameFr"}
            >
              {IMPORT_FIELD_LABELS[field]}
            </Label>
            <Select
              id={`${id}-${field}`}
              name={`map.${field}`}
              defaultValue={mapping[field] === undefined ? "" : String(mapping[field])}
            >
              <option value="">Not in the file</option>
              {headers.map((header, index) => (
                <option key={`${index}-${header}`} value={String(index)}>
                  {header || `Column ${index + 1}`}
                </option>
              ))}
            </Select>
          </div>
        ))}
      </div>
      {stockColumns.length > 0 ? (
        <p className="text-sm text-[var(--color-text-subtle)]" data-testid="import-stock-ignored">
          Ignored: {stockColumns.map((i) => `"${headers[i]}"`).join(", ")}. Stock is never imported
          from a product file; count it on the Stock page.
        </p>
      ) : null}
      <div>
        <Button type="submit" variant="secondary" loading={pending}>
          Update the preview
        </Button>
      </div>
    </form>
  );
}

async function chooseAction(
  previous: { error?: string },
  form: FormData,
): Promise<{ error?: string }> {
  const decision = form.get("decision");
  if (decision === "apply") return applyImport(previous, form);
  if (decision === "discard") return discardImport(previous, form);
  if (decision === "preview") {
    form.set("keepMapping", "1");
    return remapImport(previous, form);
  }
  return { error: "kernel.validation_failed" };
}

/** Apply, preview again, or discard an open import. */
export function ImportActions({
  importId,
  canApply,
  writes,
}: {
  readonly importId: string;
  /** False when the preview is too old or has nothing to apply. */
  readonly canApply: boolean;
  /** How many products applying creates or changes. */
  readonly writes: number;
}) {
  const [state, action, pending] = useActionState(chooseAction, {});
  const stale = state.error === "catalog.import_stale" || state.error === "catalog.import_expired";
  return (
    <div className="flex flex-col gap-3" data-testid="import-actions">
      {!pending && state.error ? (
        <Alert variant="error" title="Nothing was imported">
          {importErrorMessage(state.error)}
        </Alert>
      ) : null}
      {pending ? <output>Working…</output> : null}
      <form action={action} aria-busy={pending} className="flex flex-wrap gap-3">
        <input type="hidden" name="importId" value={importId} />
        {canApply && !stale ? (
          <Button type="submit" name="decision" value="apply" disabled={pending}>
            {writes === 0
              ? "Confirm (nothing changes)"
              : `Import ${writes} product${writes === 1 ? "" : "s"}`}
          </Button>
        ) : null}
        <Button
          type="submit"
          name="decision"
          value="preview"
          variant={canApply && !stale ? "secondary" : "primary"}
          disabled={pending}
        >
          Preview again
        </Button>
        <Button type="submit" name="decision" value="discard" variant="ghost" disabled={pending}>
          Discard
        </Button>
      </form>
    </div>
  );
}
