/**
 * `@igs/peppol` (igs-pharma#311, D-019): the Access Point, the certified provider that puts our
 * e-invoices on Peppol. Its I/O lives here and is used only by the worker, never inside a command: the
 * boundary rules allow no other app and no module to import it.
 *
 * For now there is only a fake. The real one gets its own adapter here, once the owner has chosen it.
 */

export type PeppolDocumentType = "invoice" | "credit_note";

export interface PeppolMessage {
  /** Our id of the message: the same key again returns the message already made and sends nothing. */
  readonly key: string;
  /** The company's address on Peppol, `0208:0123456789`. */
  readonly receiver: string;
  readonly type: PeppolDocumentType;
  /** The invoice or credit note, a Peppol BIS Billing 3.0 document. */
  readonly ubl: string;
}

/** What became of a message: with the provider, with the company, or refused with a short code. */
export type PeppolStatus =
  | { readonly status: "sent" | "delivered" }
  | { readonly status: "failed"; readonly refusal: string };

export interface PeppolAccessPoint {
  /** Whether the company can receive invoices on Peppol. */
  lookup(peppolId: string): Promise<boolean>;
  /** Hands a message over. Throws `PeppolError`: with a `refusal` it is final, without one try later. */
  send(message: PeppolMessage): Promise<{ readonly id: string }>;
  status(id: string): Promise<PeppolStatus>;
}

/**
 * A failed call. `refusal`: the provider's short code when it refused the message for good, `null` when
 * it gave no usable answer. Never carries the provider's text, which may repeat names and addresses.
 */
export class PeppolError extends Error {
  readonly refusal: string | null;

  constructor(refusal: string | null) {
    super(refusal ? `peppol refused the message: ${refusal}` : "peppol gave no usable answer");
    this.name = "PeppolError";
    this.refusal = refusal;
  }
}

/** Test company numbers (`0000.000.097` and `0000.000.196`) with an outcome of their own. */
export const FAKE_NOT_ON_PEPPOL = "0208:0000000097";
export const FAKE_REFUSED = "0208:0000000196";

/**
 * An Access Point for tests and local work: sends nothing. Every company receives its documents at
 * once, except the two above. It remembers nothing, so it behaves the same after a restart.
 */
export function createFakeAccessPoint(): PeppolAccessPoint {
  return {
    lookup: async (peppolId) => peppolId !== FAKE_NOT_ON_PEPPOL,
    async send({ key, receiver }) {
      if (receiver === FAKE_REFUSED) throw new PeppolError("fake_refusal");
      return { id: `fake-${key}` };
    },
    status: async () => ({ status: "delivered" }),
  };
}
