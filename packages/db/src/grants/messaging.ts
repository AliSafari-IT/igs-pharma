import { type SchemaGrants, table } from "./types";

/**
 * The back-office e-mail centre (igs-pharma#298): the platform writes templates and campaigns and
 * creates the deliveries; the worker (which holds `app` too) claims and records each delivery and
 * finishes the campaigns. Nothing is deleted: a send is a record of what went to whom.
 */
export const messaging: SchemaGrants = {
  schema: "messaging",
  usage: { app: true, worker: false },
  since: 122,
  objects: [
    table("messaging.templates", "mutable", {
      app: ["SELECT", "INSERT", "UPDATE"],
      note: "templates are archived, never deleted (past sends point at them)",
      since: 122,
    }),
    table("messaging.template_texts", "mutable", {
      app: ["SELECT", "INSERT", "UPDATE"],
      note: "per-language words of a template, upserted on save",
      since: 122,
    }),
    table("messaging.campaigns", "mutable", {
      app: ["SELECT", "INSERT", "UPDATE"],
      note: "one send of a template; status moved by the platform (cancel) and the worker",
      since: 122,
    }),
    table("messaging.deliveries", "mutable", {
      app: ["SELECT", "INSERT", "UPDATE"],
      note: "one mail to one customer: inserted with the campaign or by the welcome job, updated as sent",
      since: 122,
    }),
    table("messaging.images", "mutable", {
      app: ["SELECT", "INSERT", "UPDATE"],
      note: "uploaded logo images: inserted on upload, archived (hidden) when unused, never deleted",
      since: 128,
    }),
  ],
};
