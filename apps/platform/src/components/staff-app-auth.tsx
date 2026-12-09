"use client";

import { Passkeys, SignIn } from "@asafarim/app-auth/react";
import { Alert, Button, Stack } from "@igs/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { useStaffAuth } from "./staff-auth";

/**
 * The back-office's sign-in UI with `STAFF_AUTH_MODE=app-auth` (#254): `@asafarim/app-auth`'s
 * components on the platform's own `/api/auth/*`, in passkey-only mode. They are unstyled;
 * `app-auth.css` gives their `app-auth-…` classes the back-office's tokens.
 */

/**
 * Sign in with a passkey. A staff member without one (new, or after an owner's reset) asks for an
 * e-mail code instead, which only lets them add a passkey; they then sign in with it.
 */
export function StaffAppAuthSignIn() {
  return (
    <div data-testid="staff-app-auth-sign-in">
      <SignIn passkeyOnly locale="en" returnTo="/" />
    </div>
  );
}

/**
 * List, add, rename and remove passkeys. Adding or removing needs a passkey check in the last 10
 * minutes (#100), so a session left open on a shared counter PC cannot change them: when the last
 * check is older, the person confirms with their passkey first. A staff member always keeps one.
 */
export function StaffAppAuthPasskeys({ fresh }: { readonly fresh: boolean }) {
  const auth = useStaffAuth();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    setError(null);
    const failed = await auth.confirmPasskey();
    setBusy(false);
    if (failed) setError(failed);
    else router.refresh();
  };

  return (
    <Stack gap={4}>
      {fresh ? null : (
        <Alert variant="info" title="Confirm it's you first">
          <Stack gap={3}>
            <span>
              To add or remove a passkey, your passkey must have confirmed it's you in the last 10
              minutes.
            </span>
            <span>
              <Button variant="secondary" size="sm" onClick={confirm} disabled={busy}>
                Confirm with your passkey
              </Button>
            </span>
          </Stack>
        </Alert>
      )}
      {error ? (
        <Alert variant="error" title="Not confirmed">
          {error}
        </Alert>
      ) : null}
      <div data-testid="staff-app-auth-passkeys">
        <Passkeys locale="en" />
      </div>
    </Stack>
  );
}
