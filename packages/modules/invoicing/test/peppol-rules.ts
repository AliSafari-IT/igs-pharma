import { createHash } from "node:crypto";

import { Schema, registerCustomXPathFunction } from "node-schematron";

/**
 * The official rules a Peppol invoice is checked with (igs-pharma#311): the European EN 16931 rules and
 * the Peppol BIS Billing 3.0 rules, run on our XML by `node-schematron`.
 *
 * Downloaded, not kept here: this repository is public and the Peppol file names no licence. Always the
 * same commit, and refused when a file is not byte for byte the one we know. To move to a newer release,
 * change the commit and both checksums together.
 */
const COMMIT = "35f81dfd97a01043af84e4c546686fd6ff824877"; // release 3.1.0, 2026-12-02
const FILES = {
  "CEN-EN16931-UBL.sch": "a292cf3f33688432e37aa66da1d03aaacb4eaecbdd8ad6040f30e6310d4634d5",
  "PEPPOL-EN16931-UBL.sch": "6436303f7a2c1a4bf5eddd5c89fb0c60e2d563cd725f2ab12b2fd5ad98680ad6",
} as const;

async function download(file: string, sha256: string): Promise<string> {
  const url = `https://raw.githubusercontent.com/OpenPEPPOL/peppol-bis-invoice-3/${COMMIT}/rules/sch/${file}`;
  let failure: unknown;
  for (const wait of [0, 1_000, 4_000]) {
    await new Promise((resolve) => setTimeout(resolve, wait));
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (createHash("sha256").update(bytes).digest("hex") !== sha256) {
        throw new Error("the checksum differs");
      }
      return bytes.toString("utf8");
    } catch (error) {
      failure = error;
    }
  }
  throw new Error(`the official Peppol rules could not be downloaded (${url}): ${failure}`);
}

/**
 * The functions the Peppol file defines in XSLT, which the library can't run. The ones for other
 * countries' numbers answer "wrong": a document that ever needed one would fail here, not slip by.
 */
function registerFunctions(): void {
  const register = (
    localName: string,
    args: string[],
    returns: string,
    // biome-ignore lint/suspicious/noExplicitAny: the library types every argument as any
    run: (...a: any[]) => unknown,
  ) =>
    registerCustomXPathFunction({ namespaceURI: "utils", localName }, args, returns, (_, ...a) =>
      run(...a),
    );
  register(
    "slack",
    ["item()", "item()", "item()"],
    "xs:boolean",
    (expected: number, value: number, slack: number) => Math.abs(expected - value) <= slack + 1e-9,
  );
  register("mod97-0208", ["xs:string"], "xs:boolean", (number: string) => {
    return 97 - (Number(number.slice(0, 8)) % 97) === Number(number.slice(8, 10));
  });
  for (const name of [
    "gln",
    "mod11",
    "checkCodiceIPA",
    "checkCF",
    "checkCF16",
    "checkPIVAseIT",
    "abn",
    "TinVerification",
    "checkSEOrgnr",
    "mod89-LU_VAT",
    "check-lux-0240",
    "addPIVA",
  ]) {
    register(name, ["xs:string?"], "xs:boolean", () => false);
  }
  register("checkPIVA", ["xs:string?"], "xs:integer", () => 1);
}

/** Loads both rule files; the answer checks a document and names each rule it breaks. */
export async function loadPeppolRules(): Promise<(ubl: string) => string[]> {
  registerFunctions();
  const schemas = await Promise.all(
    Object.entries(FILES).map(async ([file, sha256]) =>
      Schema.fromString(await download(file, sha256)),
    ),
  );
  return (ubl) =>
    schemas.flatMap((schema) =>
      schema
        .validateString(ubl)
        .map((result) => `${result.assertId ?? "?"}: ${(result.message ?? "").trim()}`),
    );
}
