"use client";

import type { Buyer, BuyerField, BuyerKind } from "@igs/module-invoicing";
import { Alert, Button, Label, Select, Stack, TextField } from "@igs/ui";
import { useActionState, useId, useState } from "react";

import { type InvoiceActionState, issue } from "../app/invoices/actions";
import {
  BUYER_FIELD_LABELS,
  COUNTRY_LABELS,
  buyerIssueMessage,
  invoiceErrorMessage,
} from "./invoice-labels";

const TEXT_FIELDS = [
  "name",
  "street",
  "postalCode",
  "city",
] as const satisfies readonly BuyerField[];
type TextFieldName = (typeof TEXT_FIELDS)[number] | "vatNumber";

const KINDS = [
  ["private", "A private person"],
  ["company", "A Belgian company (sent through Peppol)"],
] as const satisfies readonly (readonly [BuyerKind, string])[];

/**
 * Issue the invoice of a paid order, with the name and address the customer gives (#309). `companies`:
 * also for a company, over Peppol (#311).
 */
export function InvoiceForm({
  orderId,
  companies,
  initial,
}: {
  readonly orderId: string;
  readonly companies: boolean;
  readonly initial: Omit<Buyer, "country" | "vatNumber">;
}) {
  const [state, action, pending] = useActionState(issue, {} as InvoiceActionState);
  const [values, setValues] = useState({ ...initial, country: "BE", vatNumber: "" });
  const [kind, setKind] = useState<BuyerKind>("private");
  const company = kind === "company";
  const fields: readonly TextFieldName[] = company ? ["vatNumber", ...TEXT_FIELDS] : TEXT_FIELDS;
  const id = useId();
  const set = (field: BuyerField) => (event: { readonly target: { readonly value: string } }) =>
    setValues((now) => ({ ...now, [field]: event.target.value }));
  return (
    // the draft lives in client state: a refused form keeps what was typed
    <form
      action={action}
      onReset={(event) => event.preventDefault()}
      aria-busy={pending}
      data-testid="invoice-form"
    >
      <Stack gap={3}>
        <input type="hidden" name="orderId" value={orderId} />
        {state.error ? (
          <Alert variant="error" title="No invoice was made">
            {invoiceErrorMessage(state.error)}
          </Alert>
        ) : null}
        {companies ? (
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 font-semibold">Who is the invoice for?</legend>
            {KINDS.map(([value, label]) => (
              <label key={value} className="flex min-h-[44px] items-center gap-3">
                <input
                  type="radio"
                  name="kind"
                  value={value}
                  checked={kind === value}
                  onChange={() => setKind(value)}
                  className="size-5"
                />
                {label}
              </label>
            ))}
          </fieldset>
        ) : null}
        {fields.map((field) => {
          const issueCode = state.fields?.[field];
          return (
            <TextField
              key={field}
              id={`${id}-${field}`}
              name={field}
              label={company && field === "name" ? "Company name" : BUYER_FIELD_LABELS[field]}
              required
              maxLength={128}
              value={values[field]}
              onChange={set(field)}
              readOnly={pending}
              error={issueCode ? buyerIssueMessage(issueCode, field) : undefined}
            />
          );
        })}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-country`} required>
            {BUYER_FIELD_LABELS.country}
          </Label>
          <Select
            id={`${id}-country`}
            name="country"
            required
            value={values.country}
            onChange={set("country")}
          >
            {Object.entries(COUNTRY_LABELS).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </Select>
          {state.fields?.country ? (
            <p className="text-sm">{buyerIssueMessage(state.fields.country, "country")}</p>
          ) : null}
        </div>
        <div>
          <Button type="submit" loading={pending}>
            Make the invoice
          </Button>
        </div>
      </Stack>
    </form>
  );
}
