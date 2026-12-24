/**
 * Negative tests for the architecture boundaries (T-003).
 * Lints in-memory snippets against the real eslint.config.mjs, using virtual file paths, so no
 * violating file ever exists on disk or in a production build. Run: `pnpm test:boundaries`.
 */
import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const eslint = new ESLint({ cwd: root });

async function violations(file, code) {
  const [result] = await eslint.lintText(code, { filePath: path.join(root, file) });
  return result.messages.filter((m) => m.ruleId?.startsWith("boundaries/"));
}

const mustFail = (name, file, code, ruleId) =>
  test(`rejects: ${name}`, async () => {
    const found = await violations(file, code);
    assert.ok(
      found.some((m) => m.ruleId === ruleId),
      `expected ${ruleId}, got: ${JSON.stringify(found.map((m) => `${m.ruleId}: ${m.message}`))}`,
    );
  });

const mustPass = (name, file, code) =>
  test(`allows: ${name}`, async () => {
    assert.deepEqual(await violations(file, code), []);
  });

// --- the three required negatives -----------------------------------------------------------
mustFail(
  "deep import into a module",
  "apps/web/src/app/x.ts",
  'import { users } from "@igs/module-identity/schema";\nconsole.log(users);\n',
  "boundaries/entry-point",
);
mustFail(
  "app -> app import",
  "apps/web/src/app/x.ts",
  'import page from "../../../platform/src/app/page";\nconsole.log(page);\n',
  "boundaries/element-types",
);
mustFail(
  "ui -> modules import",
  "packages/ui/src/x.ts",
  'import { identitySchema } from "@igs/module-identity";\nconsole.log(identitySchema);\n',
  "boundaries/element-types",
);

// --- D-011 reverse direction + other hard rules ---------------------------------------------
mustFail(
  "module-identity -> @igs/auth (D-011)",
  "packages/modules/identity/src/x.ts",
  'import { getAuth } from "@igs/auth";\nconsole.log(getAuth);\n',
  "boundaries/element-types",
);
mustFail(
  "db -> modules",
  "packages/db/src/x.ts",
  'import { identitySchema } from "@igs/module-identity";\nconsole.log(identitySchema);\n',
  "boundaries/element-types",
);
mustFail(
  "package -> app",
  "packages/config/src/x.ts",
  'import page from "../../../apps/web/src/app/[locale]/page";\nconsole.log(page);\n',
  "boundaries/element-types",
);

// --- the kernel (T-005a) ------------------------------------------------------------------------
mustFail(
  "kernel -> module",
  "packages/kernel/src/x.ts",
  'import { identitySchema } from "@igs/module-identity";\nconsole.log(identitySchema);\n',
  "boundaries/element-types",
);
mustFail(
  "kernel -> app",
  "packages/kernel/src/x.ts",
  'import page from "../../../apps/web/src/app/[locale]/page";\nconsole.log(page);\n',
  "boundaries/element-types",
);
mustFail(
  "module src -> @igs/kernel/testing (A8)",
  "packages/modules/identity/src/x.ts",
  'import { actors } from "@igs/kernel/testing";\nconsole.log(actors);\n',
  "boundaries/entry-point",
);
mustFail(
  "app src -> @igs/kernel/testing (A8)",
  "apps/web/src/app/x.ts",
  'import { actors } from "@igs/kernel/testing";\nconsole.log(actors);\n',
  "boundaries/entry-point",
);
mustFail(
  "module src -> @igs/kernel/schema (system tables are reached through commands)",
  "packages/modules/identity/src/x.ts",
  'import { idempotencyKeys } from "@igs/kernel/schema";\nconsole.log(idempotencyKeys);\n',
  "boundaries/entry-point",
);
mustPass(
  "module test/ file -> @igs/kernel/testing",
  "packages/modules/identity/test/x.ts",
  'import { actors } from "@igs/kernel/testing";\nconsole.log(actors);\n',
);
mustPass(
  "*.test.ts -> @igs/kernel/testing",
  "packages/modules/identity/src/x.test.ts",
  'import { actors } from "@igs/kernel/testing";\nconsole.log(actors);\n',
);
mustPass(
  "module -> @igs/kernel public entry",
  "packages/modules/identity/src/x.ts",
  'import { command } from "@igs/kernel";\nconsole.log(command);\n',
);
mustPass(
  "kernel -> rbac, observability, db/client",
  "packages/kernel/src/x.ts",
  'import { hasPermission } from "@igs/rbac";\nimport { logger } from "@igs/observability/logger";\nimport { getDb } from "@igs/db/client";\nconsole.log(hasPermission, logger, getDb);\n',
);

mustFail(
  "kernel -> @igs/auth (T-016 option C: the kernel depends on @igs/rbac only)",
  "packages/kernel/src/x.ts",
  'import { hasPermission } from "@igs/auth/permissions";\nconsole.log(hasPermission);\n',
  "boundaries/element-types",
);

// --- @igs/rbac is a leaf (T-016 option C): it imports nothing in-repo ----------------------------
for (const [target, specifier] of [
  ["config", "@igs/config/env"],
  ["db", "@igs/db/ids"],
  ["kernel", "@igs/kernel"],
  ["auth", "@igs/auth"],
  ["observability", "@igs/observability/logger"],
  ["crypto", "@igs/crypto"],
  ["time", "@igs/time"],
  ["module", "@igs/module-identity"],
]) {
  mustFail(
    `rbac -> ${target}`,
    "packages/rbac/src/x.ts",
    `import * as x from "${specifier}";\nconsole.log(x);\n`,
    "boundaries/element-types",
  );
}
mustFail(
  "rbac -> app",
  "packages/rbac/src/x.ts",
  'import page from "../../../apps/web/src/app/[locale]/page";\nconsole.log(page);\n',
  "boundaries/element-types",
);
mustFail(
  "module src -> @igs/rbac/testing",
  "packages/modules/identity/src/x.ts",
  'import { useCodeRbacCatalogue } from "@igs/rbac/testing";\nconsole.log(useCodeRbacCatalogue);\n',
  "boundaries/entry-point",
);
mustPass(
  "module test/ file -> @igs/rbac/testing",
  "packages/modules/identity/test/x.ts",
  'import { useCodeRbacCatalogue } from "@igs/rbac/testing";\nconsole.log(useCodeRbacCatalogue);\n',
);
mustPass(
  "auth and modules -> @igs/rbac",
  "packages/modules/identity/src/x.ts",
  'import { hasPermission } from "@igs/rbac";\nconsole.log(hasPermission);\n',
);

// --- @igs/time is a leaf: it imports nothing in-repo, and modules may use it ---------------------
for (const [target, specifier] of [
  ["config", "@igs/config/env"],
  ["db", "@igs/db/ids"],
  ["kernel", "@igs/kernel"],
  ["rbac", "@igs/rbac"],
  ["crypto", "@igs/crypto"],
  ["module", "@igs/module-privacy"],
]) {
  mustFail(
    `time -> ${target}`,
    "packages/time/src/x.ts",
    `import * as x from "${specifier}";\nconsole.log(x);\n`,
    "boundaries/element-types",
  );
}
mustPass(
  "modules -> @igs/time",
  "packages/modules/privacy/src/x.ts",
  'import { addBrusselsDays } from "@igs/time";\nconsole.log(addBrusselsDays);\n',
);

// --- the storefront read model (igs-pharma#103): composes modules, imported by apps only ------------
mustFail(
  "module -> @igs/module-storefront (no module imports the read model back)",
  "packages/modules/inventory/src/x.ts",
  'import { listStorefrontProducts } from "@igs/module-storefront";\nconsole.log(listStorefrontProducts);\n',
  "boundaries/element-types",
);
mustPass(
  "app -> @igs/module-storefront",
  "apps/web/src/x.ts",
  'import { listStorefrontProducts } from "@igs/module-storefront";\nconsole.log(listStorefrontProducts);\n',
);
mustPass(
  "storefront module -> catalog, pricing, inventory public entries",
  "packages/modules/storefront/src/x.ts",
  'import { storefrontVisible } from "@igs/module-catalog";\nimport { setPrice } from "@igs/module-pricing";\nimport { adjustStock } from "@igs/module-inventory";\nconsole.log(storefrontVisible, setPrice, adjustStock);\n',
);
mustFail(
  "storefront module -> a module's tables (deep import into its schema)",
  "packages/modules/storefront/src/x.ts",
  'import { products } from "@igs/module-catalog/schema";\nconsole.log(products);\n',
  "boundaries/entry-point",
);
mustFail(
  "storefront module -> @igs/db (it owns no tables and reads through modules)",
  "packages/modules/storefront/src/x.ts",
  'import { newId } from "@igs/db/ids";\nconsole.log(newId);\n',
  "boundaries/element-types",
);
mustFail(
  "app source -> the storefront fixtures (test code only)",
  "apps/web/src/x.ts",
  'import { FIXTURE_PRODUCTS } from "@igs/module-storefront/fixtures";\nconsole.log(FIXTURE_PRODUCTS);\n',
  "boundaries/entry-point",
);
mustPass(
  "app test -> the storefront fixtures",
  "apps/web/test/x.ts",
  'import { FIXTURE_PRODUCTS } from "@igs/module-storefront/fixtures";\nconsole.log(FIXTURE_PRODUCTS);\n',
);

// --- sanity: legitimate imports stay legal --------------------------------------------------
mustPass(
  "auth -> module-identity public entry (D-011 exception)",
  "packages/auth/src/x.ts",
  'import { identitySchema } from "@igs/module-identity";\nconsole.log(identitySchema);\n',
);
// --- D-015: apps reach data only via @igs/db/health (worker: only the kernel, since T-005b) -----------------
mustPass(
  "apps/web -> @igs/db/health (D-015)",
  "apps/web/src/app/x.ts",
  'import { dbHealthCheck } from "@igs/db/health";\nconsole.log(dbHealthCheck);\n',
);
mustFail(
  "apps/web -> @igs/db/client (D-015)",
  "apps/web/src/app/x.ts",
  'import { getDb } from "@igs/db/client";\nconsole.log(getDb);\n',
  "boundaries/entry-point",
);
mustFail(
  "apps/platform -> @igs/db/ids (D-015)",
  "apps/platform/src/app/x.ts",
  'import { newId } from "@igs/db/ids";\nconsole.log(newId);\n',
  "boundaries/entry-point",
);
mustFail(
  "apps/web -> @igs/db root entry (D-015)",
  "apps/web/src/app/x.ts",
  'import { getDb } from "@igs/db";\nconsole.log(getDb);\n',
  "boundaries/entry-point",
);
mustFail(
  "apps/worker -> @igs/db/client (exemption removed in T-005b, A7)",
  "apps/worker/src/x.ts",
  'import { getDb } from "@igs/db/client";\nconsole.log(getDb);\n',
  "boundaries/entry-point",
);
mustPass(
  "apps/worker -> @igs/kernel (A7)",
  "apps/worker/src/x.ts",
  'import { startOutboxRelay } from "@igs/kernel";\nconsole.log(startOutboxRelay);\n',
);

// --- @igs/db/testing is test-only -----------------------------------------------------------------
mustFail(
  "module src -> @igs/db/testing",
  "packages/modules/identity/src/x.ts",
  'import { withTestTx } from "@igs/db/testing";\nconsole.log(withTestTx);\n',
  "boundaries/entry-point",
);
mustFail(
  "app src -> @igs/db/testing",
  "apps/web/src/app/x.ts",
  'import { withTestTx } from "@igs/db/testing";\nconsole.log(withTestTx);\n',
  "boundaries/entry-point",
);
mustFail(
  "module src -> @igs/db/testing/global-setup",
  "packages/modules/identity/src/x.ts",
  'import setup from "@igs/db/testing/global-setup";\nconsole.log(setup);\n',
  "boundaries/entry-point",
);
mustPass(
  "module test/ file -> @igs/db/testing",
  "packages/modules/identity/test/x.ts",
  'import { withTestTx } from "@igs/db/testing";\nconsole.log(withTestTx);\n',
);
mustPass(
  "*.test.ts -> @igs/db/testing",
  "packages/modules/identity/src/x.test.ts",
  'import { withTestTx } from "@igs/db/testing";\nconsole.log(withTestTx);\n',
);
mustPass(
  "vitest.config.ts -> @igs/db/testing/global-setup",
  "packages/modules/identity/vitest.config.ts",
  'import setup from "@igs/db/testing/global-setup";\nconsole.log(setup);\n',
);

mustPass(
  "module -> db helper",
  "packages/modules/identity/src/x.ts",
  'import { newId } from "@igs/db/ids";\nconsole.log(newId);\n',
);

// --- @igs/security-headers (T-011): pure, imports nothing in-repo; apps may use it ---------------
mustFail(
  "security-headers -> config",
  "packages/security-headers/src/x.ts",
  'import { getEnv } from "@igs/config";\nconsole.log(getEnv);\n',
  "boundaries/element-types",
);
mustFail(
  "security-headers -> app",
  "packages/security-headers/src/x.ts",
  'import page from "../../../apps/web/src/app/[locale]/page";\nconsole.log(page);\n',
  "boundaries/element-types",
);
mustPass(
  "apps/web -> @igs/security-headers",
  "apps/web/src/proxy.ts",
  'import { buildSecurityHeaders } from "@igs/security-headers";\nconsole.log(buildSecurityHeaders);\n',
);
mustPass(
  "apps/platform -> @igs/security-headers",
  "apps/platform/src/proxy.ts",
  'import { generateNonce } from "@igs/security-headers";\nconsole.log(generateNonce);\n',
);

// --- circular dependencies between packages -------------------------------------------------
import { findCycle, loadWorkspaceGraph } from "./check-cycles.mjs";

test("rejects: a circular package dependency (auth <-> module-identity)", () => {
  const edges = new Map([
    ["@igs/auth", ["@igs/module-identity"]],
    ["@igs/module-identity", ["@igs/auth"]],
  ]);
  assert.deepEqual(findCycle(edges), ["@igs/auth", "@igs/module-identity", "@igs/auth"]);
});

test("allows: the real workspace graph has no cycle", () => {
  assert.equal(findCycle(loadWorkspaceGraph()), null);
});

// --- @igs/mail (igs-pharma#114): SMTP only from the worker ----------------------------------------
mustPass(
  "worker app -> @igs/mail",
  "apps/worker/src/x.ts",
  'import { createMailer } from "@igs/mail";\nconsole.log(createMailer);\n',
);
mustFail(
  "web app -> @igs/mail (no SMTP from a request)",
  "apps/web/src/x.ts",
  'import { createMailer } from "@igs/mail";\nconsole.log(createMailer);\n',
  "boundaries/element-types",
);
mustFail(
  "platform app -> @igs/mail",
  "apps/platform/src/x.ts",
  'import { createMailer } from "@igs/mail";\nconsole.log(createMailer);\n',
  "boundaries/element-types",
);
mustFail(
  "module -> @igs/mail (modules ask for mail through the outbox)",
  "packages/modules/identity/src/x.ts",
  'import { createMailer } from "@igs/mail";\nconsole.log(createMailer);\n',
  "boundaries/element-types",
);
mustFail(
  "auth package -> @igs/mail",
  "packages/auth/src/x.ts",
  'import { createMailer } from "@igs/mail";\nconsole.log(createMailer);\n',
  "boundaries/element-types",
);

// --- @igs/payments (igs-pharma#116): Mollie only from the storefront's handlers and the worker ------
mustPass(
  "web app -> @igs/payments",
  "apps/web/src/x.ts",
  'import { createMollieClient } from "@igs/payments";\nconsole.log(createMollieClient);\n',
);
mustPass(
  "worker app -> @igs/payments",
  "apps/worker/src/x.ts",
  'import { createMollieClient } from "@igs/payments";\nconsole.log(createMollieClient);\n',
);
mustFail(
  "platform app -> @igs/payments",
  "apps/platform/src/x.ts",
  'import { createMollieClient } from "@igs/payments";\nconsole.log(createMollieClient);\n',
  "boundaries/element-types",
);
mustFail(
  "module -> @igs/payments (no external I/O from a command, D-019)",
  "packages/modules/orders/src/x.ts",
  'import { createMollieClient } from "@igs/payments";\nconsole.log(createMollieClient);\n',
  "boundaries/element-types",
);

// --- @igs/shipping (igs-pharma#202): Sendcloud only from the worker and the back-office's label route ---
mustPass(
  "worker app -> @igs/shipping",
  "apps/worker/src/x.ts",
  'import { createSendcloudClient } from "@igs/shipping";\nconsole.log(createSendcloudClient);\n',
);
mustPass(
  "platform app -> @igs/shipping",
  "apps/platform/src/x.ts",
  'import { createSendcloudClient } from "@igs/shipping";\nconsole.log(createSendcloudClient);\n',
);
mustFail(
  "web app -> @igs/shipping",
  "apps/web/src/x.ts",
  'import { createSendcloudClient } from "@igs/shipping";\nconsole.log(createSendcloudClient);\n',
  "boundaries/element-types",
);
mustFail(
  "module -> @igs/shipping (no external I/O from a command, D-019)",
  "packages/modules/orders/src/x.ts",
  'import { createSendcloudClient } from "@igs/shipping";\nconsole.log(createSendcloudClient);\n',
  "boundaries/element-types",
);

// --- @igs/peppol (igs-pharma#311): the Access Point only from the worker ---
mustPass(
  "worker app -> @igs/peppol",
  "apps/worker/src/x.ts",
  'import { createFakeAccessPoint } from "@igs/peppol";\nconsole.log(createFakeAccessPoint);\n',
);
mustFail(
  "web app -> @igs/peppol",
  "apps/web/src/x.ts",
  'import { createFakeAccessPoint } from "@igs/peppol";\nconsole.log(createFakeAccessPoint);\n',
  "boundaries/element-types",
);
mustFail(
  "platform app -> @igs/peppol",
  "apps/platform/src/x.ts",
  'import { createFakeAccessPoint } from "@igs/peppol";\nconsole.log(createFakeAccessPoint);\n',
  "boundaries/element-types",
);
mustFail(
  "module -> @igs/peppol (no external I/O from a command, D-019)",
  "packages/modules/invoicing/src/x.ts",
  'import { createFakeAccessPoint } from "@igs/peppol";\nconsole.log(createFakeAccessPoint);\n',
  "boundaries/element-types",
);
