"use client";

import { Alert, Button } from "@igs/ui";
import { useActionState } from "react";

import { type EmailFormState, cancelCampaignAction } from "../app/emails/actions";
import { emailErrorMessage } from "./email-labels";

/** Cancels a scheduled send, or stops a running one (igs-pharma#298). */
export function EmailCampaignCancel({ id, running }: { id: string; running: boolean }) {
  const [state, action, pending] = useActionState(cancelCampaignAction, {} as EmailFormState);
  return (
    <form
      action={action}
      onSubmit={(event) => {
        const question = running
          ? "Stop this send? The e-mails not sent yet are not sent."
          : "Cancel this send? Nobody gets it.";
        if (!window.confirm(question)) event.preventDefault();
      }}
      className="grid gap-3"
    >
      <input type="hidden" name="id" value={id} />
      {state.error ? (
        <Alert variant="error" title="That did not work">
          {emailErrorMessage(state.error)}
        </Alert>
      ) : null}
      <div>
        <Button type="submit" variant="secondary" loading={pending} data-testid="email-cancel">
          {running ? "Stop sending" : "Cancel this send"}
        </Button>
      </div>
    </form>
  );
}
