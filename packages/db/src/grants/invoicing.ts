import { type SchemaGrants, fn, table } from "./types";

/** Invoices and credit notes (igs-pharma#309): the runtime reads and adds, never changes or deletes. */
export const invoicing: SchemaGrants = {
  schema: "invoicing",
  usage: { app: true, worker: false },
  since: 140,
  objects: [
    table("invoicing.counters", "mutable", {
      app: ["SELECT", "INSERT", "UPDATE"],
      note: "the last number per type and year; a trigger only lets it go up by one",
      since: 140,
    }),
    table("invoicing.documents", "append_only", {
      app: ["SELECT", "INSERT"],
      note: "issued documents are final and kept 10 years",
      since: 140,
    }),
    table("invoicing.document_lines", "append_only", { app: ["SELECT", "INSERT"], since: 140 }),
    table("invoicing.vat_totals", "append_only", { app: ["SELECT", "INSERT"], since: 140 }),
    fn("invoicing.reject_mutation()", {
      note: "trigger function: documents are final",
      since: 140,
    }),
    fn("invoicing.counter_guard()", {
      note: "trigger function: a series goes up by one",
      since: 140,
    }),
    fn("invoicing.counter_used()", {
      note: "deferred constraint trigger function: a number taken has its document",
      since: 140,
    }),
    fn("invoicing.document_guard()", {
      note: "trigger function: the next number, dated in its year; a credit note matches its invoice",
      since: 140,
    }),
    fn("invoicing.document_adds_up()", {
      note: "deferred constraint trigger function: the lines and VAT per rate add up",
      since: 140,
    }),
    table("invoicing.transmissions", "mutable", {
      app: ["SELECT", "INSERT", "UPDATE"],
      note: "companies' documents over Peppol (#311): a trigger lets only the progress change",
      since: 144,
    }),
    fn("invoicing.transmission_guard()", {
      note: "trigger function: the message sent is final",
      since: 144,
    }),
    fn("invoicing.document_transmitted()", {
      note: "deferred constraint trigger function: a company's document has its Peppol message",
      since: 144,
    }),
  ],
};
