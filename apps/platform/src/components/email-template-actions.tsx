"use client";

import { Alert, Button } from "@igs/ui";
import { useActionState, useState } from "react";

import { type EmailFormState, archiveTemplateAction, sendTestAction } from "../app/emails/actions";
import { emailErrorMessage } from "./email-labels";

/**
 * "Send me a test" and "Archive" for one e-mail (igs-pharma#298). The test goes to the staff member's
 * own address, with the SAVED texts: save first.
 */
export function EmailTemplateActions({ id, isSystem }: { id: string; isSystem: boolean }) {
  const [test, testAction, testing] = useActionState(sendTestAction, {} as EmailFormState);
  const [archive, archiveAction, archiving] = useActionState(
    archiveTemplateAction,
    {} as EmailFormState,
  );
  const [submissionId] = useState(() => crypto.randomUUID());
  const error = test.error ?? archive.error;

  return (
    <div className="grid gap-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface,var(--color-bg))] p-4">
      <div className="flex flex-wrap items-center gap-3">
        <form action={testAction}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="submissionId" value={submissionId} />
          <Button type="submit" variant="secondary" loading={testing} data-testid="email-test">
            Send me a test
          </Button>
        </form>
        {isSystem ? null : (
          <form
            action={archiveAction}
            onSubmit={(event) => {
              if (!window.confirm("Archive this e-mail? It can no longer be sent.")) {
                event.preventDefault();
              }
            }}
          >
            <input type="hidden" name="id" value={id} />
            <Button type="submit" variant="ghost" loading={archiving}>
              Archive
            </Button>
          </form>
        )}
        <span className="text-sm text-[var(--color-text-subtle)]">
          The test uses the saved version and goes to your own address.
        </span>
      </div>
      {error ? (
        <Alert variant="error" title="That did not work">
          {emailErrorMessage(error)}
        </Alert>
      ) : test.done === "tested" ? (
        <Alert variant="success" title="Test on its way">
          It arrives within a minute, in your account's language.
        </Alert>
      ) : null}
    </div>
  );
}
