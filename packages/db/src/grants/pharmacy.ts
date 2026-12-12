import { type SchemaGrants, table } from "./types";

/** The pharmacy's public details (igs-pharma#259) and legal texts: the platform writes them, the storefront reads them. */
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
    // the legal texts, versioned: DELETE only ever removes a draft (the command refuses the rest)
    table("pharmacy.legal_document_versions", "mutable", {
      app: ["SELECT", "INSERT", "UPDATE", "DELETE"],
      note: "drafts are edited and deleted; published and superseded versions are kept for good",
      since: 118,
    }),
  ],
};
