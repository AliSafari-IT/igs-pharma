"use client";

import { Alert, Button, Stack } from "@igs/ui";
import { useActionState, useEffect, useId, useRef, useState } from "react";

import { type AddStaffState, addStaff } from "../app/staff/actions";
import { identityErrorMessage } from "./identity-labels";
import { useStaffAuth } from "./staff-auth";

interface Props {
  /** The roles a new staff member can start with (key + label), in catalogue order. */
  readonly roles: readonly { readonly key: string; readonly label: string }[];
}

const timeFormat = new Intl.DateTimeFormat("en-GB", {
  timeStyle: "short",
  timeZone: "Europe/Brussels",
});

const field =
  "w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-2 text-[var(--color-text)]";

/**
 * "Add staff member" on the Staff page (igs-pharma#256): name, e-mail and a starting role. Shows the
 * new person's enrolment link ONCE (or, with STAFF_AUTH_MODE=app-auth, where they set up a passkey with
 * an e-mail code). When the owner's own passkey check is older than 10 minutes, it asks for their
 * passkey and then retries with what was typed.
 */
export function AddStaffDialog({ roles }: Props) {
  const [state, action, pending] = useActionState(addStaff, {} as AddStaffState);
  const auth = useStaffAuth();
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const id = useId();
  const needsFreshProof = state.error === "identity.fresh_mfa_required";
  const done = Boolean(state.link || state.signInUrl);

  useEffect(() => {
    if ((state.error || state.link || state.signInUrl) && !dialog.current?.open) {
      dialog.current?.showModal();
    }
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

  return (
    <>
      <div>
        <Button onClick={() => dialog.current?.showModal()}>Add staff member</Button>
      </div>
      <dialog
        ref={dialog}
        aria-labelledby={`${id}-title`}
        className="m-auto w-full max-w-lg rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-6 text-[var(--color-text)] shadow-lg backdrop:bg-black/50"
      >
        <Stack gap={4}>
          <h2 id={`${id}-title`} className="font-display text-2xl font-semibold">
            Add staff member
          </h2>
          {done ? (
            <>
              <Alert variant="success" title="Staff member added">
                {state.email} has an account now, without a passkey yet.
              </Alert>
              {state.signInUrl ? (
                <p>
                  Tell them to open <code className="break-all">{state.signInUrl}</code>, choose
                  "Set one up with an e-mail code" and enter the code they get by e-mail. The code
                  only lets them add a passkey; they then sign in with it.
                </p>
              ) : (
                <>
                  <p>
                    Send them this link through a channel you trust (in person, a call, a secure
                    messenger). It works once, until{" "}
                    {state.expiresAt ? timeFormat.format(new Date(state.expiresAt)) : "15 minutes"}.
                    It is not shown again. If it runs out, use "Reset sign-in" on their row.
                  </p>
                  <p>
                    <code className="block break-all rounded-[var(--radius-md)] bg-[var(--color-surface)] p-3">
                      {state.link}
                    </code>
                  </p>
                </>
              )}
              <div>
                <Button variant="ghost" onClick={() => dialog.current?.close()}>
                  Close
                </Button>
              </div>
            </>
          ) : (
            <form ref={form} action={action}>
              <Stack gap={4}>
                <p>
                  They get their own account and set up their own passkey. Use an address that is
                  not already a customer's or another staff member's.
                </p>
                <label className="grid gap-1">
                  <span className="font-medium">Full name</span>
                  <input
                    name="name"
                    required
                    maxLength={200}
                    autoComplete="off"
                    className={field}
                  />
                </label>
                <label className="grid gap-1">
                  <span className="font-medium">E-mail</span>
                  <input
                    name="email"
                    type="email"
                    required
                    maxLength={254}
                    autoComplete="off"
                    className={field}
                  />
                </label>
                <label className="grid gap-1">
                  <span className="font-medium">Role</span>
                  <select name="roleKey" required className={field} defaultValue="">
                    <option value="" disabled>
                      Choose a role
                    </option>
                    {roles.map((role) => (
                      <option key={role.key} value={role.key}>
                        {role.label}
                      </option>
                    ))}
                  </select>
                  <span className="text-sm text-[var(--color-text-subtle)]">
                    You can add more roles afterwards with "Access". Pharmacist roles are given by
                    the pharmacist-titular.
                  </span>
                </label>
                {needsFreshProof ? (
                  <Alert variant="info" title="Confirm it's you first">
                    For this change your own passkey must have confirmed it's you in the last 10
                    minutes.
                  </Alert>
                ) : state.error ? (
                  <Alert variant="error" title="The staff member was not added">
                    {identityErrorMessage(state.error)}
                  </Alert>
                ) : null}
                {confirmError ? (
                  <Alert variant="error" title="That didn't work">
                    {confirmError}
                  </Alert>
                ) : null}
                <div className="flex gap-3">
                  {needsFreshProof ? (
                    <Button type="button" onClick={confirmAndRetry} loading={pending}>
                      Confirm with your passkey
                    </Button>
                  ) : (
                    <Button type="submit" loading={pending}>
                      Add staff member
                    </Button>
                  )}
                  <Button variant="ghost" onClick={() => dialog.current?.close()}>
                    Cancel
                  </Button>
                </div>
              </Stack>
            </form>
          )}
        </Stack>
      </dialog>
    </>
  );
}
