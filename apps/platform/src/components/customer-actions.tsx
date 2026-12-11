"use client";

import { Alert, Button, Stack } from "@igs/ui";
import { useActionState, useEffect, useId, useRef, useState } from "react";

import { type CustomerActionState, customerAction } from "../app/customers/actions";
import { identityErrorMessage } from "./identity-labels";
import { useStaffAuth } from "./staff-auth";

interface Props {
  readonly userId: string;
  /** Shown in the dialog title. */
  readonly name: string;
  readonly status: "active" | "suspended";
  /** The customer's language: the sign-in mail's link opens the webshop in it. */
  readonly locale: string;
}

const DONE: Record<NonNullable<CustomerActionState["done"]>, string> = {
  suspended: "The account is suspended. They are signed out and can't sign in or order.",
  reactivated: "The account is active again. They can sign in.",
  mailed: "The sign-in mail is on its way, in their language.",
};

/**
 * "Manage account" on a customer's page (igs-pharma#279): suspend or reactivate the account, or send
 * the webshop sign-in mail again. There is no e-mail change and no delete: erasure is a data request.
 * When the server answers that the acting person's passkey check is older than 10 minutes, the dialog
 * asks for the passkey and submits the SAME form again (same submission id: the change happens once).
 */
export function CustomerActions({ userId, name, status, locale }: Props) {
  const [state, action, pending] = useActionState(customerAction, {} as CustomerActionState);
  const auth = useStaffAuth();
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const id = useId();
  const [submissionId, setSubmissionId] = useState(() => crypto.randomUUID());
  // controlled: React resets the form after its action, and the retry must repeat the same choice
  const [intent, setIntent] = useState("");
  const needsFreshProof = state.error === "identity.fresh_mfa_required";

  useEffect(() => {
    if (state.done) setSubmissionId(crypto.randomUUID());
  }, [state]);

  async function confirmAndRetry() {
    setConfirmError(null);
    const failed = await auth.confirmPasskey();
    if (failed) {
      setConfirmError(failed);
      return;
    }
    form.current?.requestSubmit();
  }

  const choose = (next: string) => () => {
    // a new choice is a new change: it gets its own submission id
    if (next !== intent) setSubmissionId(crypto.randomUUID());
    setIntent(next);
  };

  return (
    <>
      <Button variant="secondary" onClick={() => dialog.current?.showModal()}>
        Manage account
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby={`${id}-title`}
        className="m-auto w-full max-w-lg rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-6 text-[var(--color-text)] shadow-lg backdrop:bg-black/50"
      >
        <form ref={form} action={action}>
          <Stack gap={4}>
            <h2 id={`${id}-title`} className="font-display text-2xl font-semibold">
              Account of {name}
            </h2>
            <input type="hidden" name="userId" value={userId} />
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="submissionId" value={submissionId} />
            <input type="hidden" name="intent" value={intent} />
            <p className="text-sm text-[var(--color-text-subtle)]">
              Their e-mail address can't be changed here, and the account can't be deleted: to erase
              their data, log a data request.
            </p>
            {state.done ? (
              <Alert variant="success" title="Done">
                {DONE[state.done]}
              </Alert>
            ) : needsFreshProof ? (
              <Alert variant="info" title="Confirm it's you first">
                For this change your own passkey must have confirmed it's you in the last 10
                minutes.
              </Alert>
            ) : state.error ? (
              <Alert variant="error" title="That was not done">
                {identityErrorMessage(state.error)}
              </Alert>
            ) : null}
            {confirmError ? (
              <Alert variant="error" title="That didn't work">
                {confirmError}
              </Alert>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {needsFreshProof ? (
                <Button type="button" onClick={confirmAndRetry} loading={pending}>
                  Confirm with your passkey
                </Button>
              ) : (
                <>
                  {status === "active" ? (
                    <>
                      <Button type="submit" onClick={choose("mail")} loading={pending}>
                        Send the sign-in mail again
                      </Button>
                      <Button
                        type="submit"
                        variant="danger"
                        onClick={choose("suspend")}
                        loading={pending}
                      >
                        Suspend account
                      </Button>
                    </>
                  ) : (
                    <Button type="submit" onClick={choose("reactivate")} loading={pending}>
                      Reactivate account
                    </Button>
                  )}
                </>
              )}
              <Button type="button" variant="ghost" onClick={() => dialog.current?.close()}>
                Close
              </Button>
            </div>
          </Stack>
        </form>
      </dialog>
    </>
  );
}
