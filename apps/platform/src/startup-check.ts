import { assertCompanyInvoicesReady } from "@igs/config/env";

/**
 * Settings that would issue invoices nobody can send stop the server here, with a readable message
 * (igs-pharma#311). It exits itself: after an error in `register`, Next logs it and keeps running.
 */
export function checkStartup(): void {
  try {
    assertCompanyInvoicesReady();
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  }
}
