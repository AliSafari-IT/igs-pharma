"use client";

import { confirmPasskey } from "@asafarim/app-auth/react";
import { authClient } from "@igs/auth/client";
import { type ReactNode, createContext, useContext, useMemo } from "react";

import { authErrorMessage } from "./auth-errors";

/**
 * The browser half of the staff sign-in, for both `STAFF_AUTH_MODE`s (#254): Better Auth's client
 * (36b) or `@asafarim/app-auth`'s routes on the same `/api/auth`. The root layout passes the mode, so
 * the client components that sign out or ask for a fresh passkey never pick the wrong library.
 */
export type StaffAuthMode = "better-auth" | "app-auth";

export interface StaffAuthClient {
  readonly mode: StaffAuthMode;
  /**
   * Checks one of the signed-in person's own passkeys again on THIS session (the fresh proof, #100).
   * `null` when it worked, otherwise the text to show.
   */
  confirmPasskey(): Promise<string | null>;
  /** Ends this session on the server. Never throws: the next request resolves the session again. */
  signOut(): Promise<void>;
}

const BASE_PATH = "/api/auth";

function clientFor(mode: StaffAuthMode): StaffAuthClient {
  if (mode === "app-auth") {
    return {
      mode,
      confirmPasskey: async () =>
        (await confirmPasskey(BASE_PATH))
          ? null
          : "Your passkey didn't confirm it's you. Try again, with the passkey you sign in with.",
      signOut: async () => {
        await fetch(`${BASE_PATH}/logout`, {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: "{}",
        }).catch(() => undefined);
      },
    };
  }
  return {
    mode,
    confirmPasskey: async () => {
      try {
        const result = await authClient.signIn.passkey();
        return result?.error ? authErrorMessage(result.error) : null;
      } catch {
        return authErrorMessage(null);
      }
    },
    signOut: async () => {
      await authClient.signOut().catch(() => undefined);
    },
  };
}

const StaffAuthContext = createContext<StaffAuthClient>(clientFor("better-auth"));

export function StaffAuthProvider({
  mode,
  children,
}: {
  readonly mode: StaffAuthMode;
  readonly children: ReactNode;
}) {
  const client = useMemo(() => clientFor(mode), [mode]);
  return <StaffAuthContext.Provider value={client}>{children}</StaffAuthContext.Provider>;
}

export function useStaffAuth(): StaffAuthClient {
  return useContext(StaffAuthContext);
}
