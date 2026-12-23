import { type SchemaGrants, fn, table } from "./types";

const ALL = ["SELECT", "INSERT", "UPDATE", "DELETE"] as const;

/**
 * Accounts and the RBAC catalogue. The catalogue (`roles`, `permissions`, `role_permissions`) is
 * written by migrations only, so the runtime reads it.
 */
export const identity: SchemaGrants = {
  schema: "identity",
  usage: { app: true, worker: false },
  objects: [
    table("identity.users", "mutable", { app: ["SELECT", "INSERT", "UPDATE"] }),
    table("identity.accounts", "mutable", { app: ALL }),
    table("identity.sessions", "mutable", { app: ALL }),
    table("identity.verifications", "mutable", { app: ALL }),
    table("identity.two_factors", "mutable", { app: ALL }),
    table("identity.passkeys", "mutable", { app: ALL }),
    table("identity.user_roles", "mutable", { app: ["SELECT", "INSERT", "DELETE"] }),
    // the database-backed rate limiter and the mail links waiting for the worker (igs-pharma#114);
    // the worker gets its own grant on mail_tokens with the mail jobs
    table("identity.rate_limits", "mutable", { app: ALL, since: 44 }),
    table("identity.mail_tokens", "mutable", { app: ALL, since: 44 }),
    // field intake (back-office): staff invitations to create a webshop account; DELETE for the purge
    table("identity.field_intakes", "mutable", { app: ALL, since: 109 }),
    // a customer's own details and saved addresses (storefront); DELETE: removing an address
    table("identity.customer_profiles", "mutable", { app: ALL, since: 116 }),
    table("identity.customer_addresses", "mutable", { app: ALL, since: 116 }),
    table("identity.terms_acceptances", "append_only", {
      app: ["SELECT", "INSERT"],
      note: "proof of who accepted which version of the terms (igs-pharma#305)",
      since: 137,
    }),
    fn("identity.reject_terms_mutation()", { note: "trigger function", since: 137 }),
    table("identity.roles", "catalogue", { app: ["SELECT"] }),
    table("identity.permissions", "catalogue", { app: ["SELECT"] }),
    table("identity.role_permissions", "catalogue", { app: ["SELECT"] }),
  ],
};
