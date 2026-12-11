import { type SchemaGrants, table } from "./types";

/** The webshop's "What's new" promo video (igs-pharma#268): the platform writes it, the storefront reads it. */
export const promo: SchemaGrants = {
  schema: "promo",
  usage: { app: true, worker: false },
  since: 104,
  objects: [
    table("promo.promos", "mutable", {
      app: ["SELECT", "INSERT", "UPDATE"],
      note: "one row per audience, upserted by the staff command; never deleted",
      since: 104,
    }),
    table("promo.texts", "mutable", {
      app: ["SELECT", "INSERT", "UPDATE"],
      note: "per-language words of a promo; rows cascade with their promo",
      since: 104,
    }),
    table("promo.media", "mutable", {
      app: ["SELECT", "INSERT", "DELETE"],
      note: "uploaded videos: inserted on upload, deleted when nothing points at them (never updated)",
      since: 104,
    }),
  ],
};
