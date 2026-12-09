/**
 * Bootstrap CLI (36b, Q4): creates the first `owner` (or, with `--role pharmacist_titular`, the
 * first titular pharmacist) and prints a single-use enrolment link valid for 15 minutes. The person
 * opens it, lands signed in on "Set up 2-step login", and enrols a passkey (or an authenticator app).
 * No password is ever set. It refuses when the role already has a holder.
 *
 * `--reissue --email <e>` issues a new link (replacing unused ones) when the first expired or was
 * lost: only for an active owner or titular with no second factor yet (`identity.enrolment.reissued`).
 *
 * `--reset-factors --email <e>` is the last resort (igs-pharma#90) when an owner or titular lost
 * their passkey and nobody else can use "Reset sign-in" on the Staff page: it deletes all their
 * passkeys and authenticator apps, ends their sessions and prints a new link
 * (`identity.factors.reset`). Server only: whoever runs it already holds the database's owner role.
 *
 *   node dist/bootstrap-owner.js --email owner@example.be --name "An Owner" \
 *     --base-url https://platform.example.be [--role pharmacist_titular]
 *   node dist/bootstrap-owner.js --reissue --email owner@example.be --base-url https://platform.example.be
 *   node dist/bootstrap-owner.js --reset-factors --email owner@example.be --base-url https://platform.example.be
 *   (dev: pnpm --filter @igs/worker bootstrap-owner -- --email … --name … --base-url http://localhost:3001)
 *
 * Runs through the kernel as a system actor holding `system_bootstrap` (no user can hold it), so the
 * creation is audited (`identity.owner.bootstrapped`). The token is printed once, inside the URL
 * fragment (never sent to a server, so never in an access log); only its SHA-256 is stored.
 */
import { parseArgs } from "node:util";

import { prepareStaffAppAuthAccount } from "@igs/auth/staff-install";
import { buildDbSsl } from "@igs/config/db-ssl";
import { adoptMigrateDsn, parseEnvFor, workerEnv } from "@igs/config/env";
import { checkDatabase, closeDatabase, configureKernel, isDomainError } from "@igs/kernel";
import { createAuditPort, registerAuditAction } from "@igs/module-audit";
import {
  bootstrapStaff,
  ensureRbacCatalogue,
  registerAuditActions as registerIdentityAuditActions,
  reissueEnrolment,
  resetSignInByOperator,
} from "@igs/module-identity";

const USAGE = [
  "usage: bootstrap-owner --email <e-mail> --name <full name> --base-url <platform URL> [--role owner|pharmacist_titular]",
  "       bootstrap-owner --reissue --email <e-mail> --base-url <platform URL>",
  "       bootstrap-owner --reset-factors --email <e-mail> --base-url <platform URL>",
].join("\n");

const BOOTSTRAP_ACTOR = {
  type: "system",
  id: "bootstrap-cli",
  roles: ["system_bootstrap"],
} as const;

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

/** The platform origin the link points at: https, or http only for localhost (development). */
function enrolmentLink(baseUrl: string, token: string): string {
  let url: URL;
  try {
    url = new URL("/enrol", baseUrl);
  } catch {
    throw new Error(`--base-url is not a URL: ${baseUrl}`);
  }
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) {
    throw new Error("--base-url must use https (http is accepted for localhost only)");
  }
  url.hash = new URLSearchParams({ token }).toString();
  return url.toString();
}

async function main() {
  const { values } = parseArgs({
    options: {
      email: { type: "string" },
      name: { type: "string" },
      role: { type: "string", default: "owner" },
      "base-url": { type: "string" },
      reissue: { type: "boolean", default: false },
      "reset-factors": { type: "boolean", default: false },
    },
    strict: true,
  });
  const reissue = values.reissue === true;
  const reset = values["reset-factors"] === true;
  if (reissue && reset) fail(USAGE);
  if (!values.email || !values["base-url"] || (!reissue && !reset && !values.name)) fail(USAGE);
  // validate the URL before touching the database
  try {
    enrolmentLink(values["base-url"], "x");
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
  }

  let env: ReturnType<typeof parseEnvFor<typeof workerEnv>>;
  try {
    // a one-shot operator tool: it runs as the administrative role (igs-pharma#66)
    adoptMigrateDsn();
    env = parseEnvFor(workerEnv);
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
  }

  registerIdentityAuditActions(registerAuditAction);
  configureKernel({ audit: createAuditPort() });
  try {
    await checkDatabase();
    await ensureRbacCatalogue();
    const { userId, token, expiresAt } = reset
      ? await resetSignInByOperator({ email: values.email }, BOOTSTRAP_ACTOR)
      : reissue
        ? await reissueEnrolment({ email: values.email }, BOOTSTRAP_ACTOR)
        : await bootstrapStaff(
            { email: values.email, name: values.name, roleKey: values.role },
            BOOTSTRAP_ACTOR,
          );
    if (env.STAFF_AUTH_MODE === "app-auth") {
      // #254: no enrolment links. The account is ready in staff_auth (and, for a reset, emptied); the
      // person sets up a passkey on the sign-in page with an e-mail code.
      await prepareStaffAppAuthAccount(
        { connectionString: env.DATABASE_URL, ssl: buildDbSsl(env).options },
        { userId, email: values.email, reset },
      );
      process.stdout.write(
        [
          reset
            ? `Sign-in of ${values.email} reset: their passkeys are deleted and they are signed out everywhere.`
            : reissue
              ? `${values.email} can set up their passkey.`
              : `Created ${values.role} ${values.email}.`,
          `They open ${new URL("/sign-in", values["base-url"]).toString()}, choose "Set one up with an e-mail code",`,
          "enter the code sent to their e-mail, add a passkey, then sign in with it.",
          "",
        ].join("\n"),
      );
      return;
    }
    process.stdout.write(
      [
        reset
          ? `Sign-in of ${values.email} reset: their passkeys and authenticator apps are deleted and they are signed out everywhere.`
          : reissue
            ? `New enrolment link for ${values.email}; earlier links no longer work.`
            : `Created ${values.role} ${values.email}.`,
        "Send them this link through a channel you trust. It works once, until",
        `${expiresAt.toISOString()}:`,
        "",
        enrolmentLink(values["base-url"], token),
        "",
      ].join("\n"),
    );
  } catch (error) {
    if (!isDomainError(error)) throw error;
    // not fail(): process.exit() would skip the finally below
    process.stderr.write(`refused: ${error.code}\n`);
    process.exitCode = 1;
  } finally {
    await closeDatabase();
  }
}

main().catch((error: unknown) => {
  fail(error instanceof Error ? (error.stack ?? error.message) : String(error));
});
