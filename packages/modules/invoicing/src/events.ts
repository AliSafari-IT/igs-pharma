import { defineEvent } from "@igs/kernel";
import { z } from "zod";

/** A company's document is ready to go over Peppol (igs-pharma#311); the worker sends it. */
export const TransmissionRequested = defineEvent(
  "invoicing.transmission.requested",
  1,
  z.object({ documentId: z.uuid() }),
);
