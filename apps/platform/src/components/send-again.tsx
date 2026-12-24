"use client";

import { Button } from "@igs/ui";
import { useActionState } from "react";

import { type InvoiceActionState, sendAgain } from "../app/invoices/actions";
import { invoiceErrorMessage } from "./invoice-labels";

/** Sends a company's document that Peppol did not deliver again (igs-pharma#311). */
export function SendAgain({
  documentId,
  reference,
}: { readonly documentId: string; readonly reference: string }) {
  const [state, action, pending] = useActionState(sendAgain, {} as InvoiceActionState);
  return (
    <form action={action} className="flex flex-col items-start gap-1">
      <input type="hidden" name="documentId" value={documentId} />
      <Button type="submit" variant="secondary" size="sm" loading={pending}>
        Send again <span className="sr-only">{reference}</span>
      </Button>
      {state.error ? (
        <p role="alert" className="text-sm text-[var(--color-error-text)]">
          {invoiceErrorMessage(state.error)}
        </p>
      ) : null}
    </form>
  );
}
