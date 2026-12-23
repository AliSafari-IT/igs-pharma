"use client";

import type { Buyer, BuyerField } from "@igs/module-invoicing";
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

/** Issue the invoice of a paid order, with the name and address the customer gives (#309). */
export function InvoiceForm({
  orderId,
  initial,
}: { readonly orderId: string; readonly initial: Omit<Buyer, "country"> }) {
  const [state, action, pending] = useActionState(issue, {} as InvoiceActionState);
  const [values, setValues] = useState({ ...initial, country: "BE" });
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
        {TEXT_FIELDS.map((field) => {
          const issueCode = state.fields?.[field];
          return (
            <TextField
              key={field}
              id={`${id}-${field}`}
              name={field}
              label={BUYER_FIELD_LABELS[field]}
              required
              maxLength={128}
              value={values[field]}
              onChange={set(field)}
              readOnly={pending}
              error={issueCode ? buyerIssueMessage(issueCode) : undefined}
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
