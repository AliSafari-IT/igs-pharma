import { type SchemaGrants, table } from "./types";

/** The pharmacy's public details (igs-pharma#259): the platform writes them, the storefront reads them. */
export const pharmacy: SchemaGrants = {
  schema: "pharmacy",
  usage: { app: true, worker: false },
  since: 100,
  objects: [
    table("pharmacy.details", "mutable", {
      app: ["SELECT", "INSERT", "UPDATE"],
      note: "one row, upserted by the owner's command; never deleted",
      since: 100,
    }),
  ],
};
