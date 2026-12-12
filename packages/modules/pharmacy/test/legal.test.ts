// The legal texts on real Postgres: the built-in draft until a version is published, drafts and their
// concurrency guard, publishing (fresh passkey, every language filled in), superseded versions kept
// for good, deleting only drafts, who may do what, and an audit without the text.
import { randomUUID } from "node:crypto";

import {
  LEGAL_DOCUMENTS,
  LEGAL_LOCALES,
  PHARMACY_IDENTITY,
  fillPlaceholders,
  legalTextIssue,
} from "@igs/config";
import { type IsolatedDatabase, createIsolatedDatabase } from "@igs/db/testing";
import { type Actor, isDomainError } from "@igs/kernel";
import { type KernelTestHandles, configureKernelForTests } from "@igs/kernel/testing";
import { createAuditPort, registerAuditAction } from "@igs/module-audit";
import { loadRbacCatalogue } from "@igs/module-identity";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  deleteLegalDraft,
  getLegalVersion,
  getPublicLegalText,
  listLegalDocuments,
  publishLegalDraft,
  registerAuditActions,
  saveLegalDraft,
} from "../src";
import { LEGAL_DEFAULTS } from "../src/legal-defaults";

let iso: IsolatedDatabase;
let kernel: KernelTestHandles;
let now: Date;

beforeAll(async () => {
  iso = await createIsolatedDatabase();
  await loadRbacCatalogue(iso.db);
  registerAuditActions(registerAuditAction);
});
afterAll(async () => {
  await iso?.drop();
});
beforeEach(async () => {
  kernel = configureKernelForTests({ db: iso.db, audit: createAuditPort() });
  now = new Date();
  kernel.clock.set(now);
  await iso.sql`DELETE FROM pharmacy.legal_document_versions`;
});

const staff = (roles: string[], checkedMinutesAgo: number | null = 1): Actor => ({
  type: "user",
  id: randomUUID(),
  roles,
  kind: "staff",
  mfaVerified: true,
  passkeyCheckedAt:
    checkedMinutesAgo === null ? null : new Date(now.getTime() - checkedMinutesAgo * 60_000),
});
const visitor: Actor = { type: "anonymous", id: randomUUID(), roles: [] };

const codeOf = async (promise: Promise<unknown>): Promise<string> => {
  try {
    await promise;
  } catch (error) {
    if (isDomainError(error)) return error.code;
    throw error;
  }
  return "no error";
};

const BODIES = {
  nl: "## Een\n\nTekst",
  fr: "## Un\n\nTexte",
  de: "## Eins\n\nText",
  en: "## One\n\nText",
};

describe("the built-in draft", () => {
  it("is what the shop shows until a version is published, in every language", async () => {
    for (const document of LEGAL_DOCUMENTS) {
      for (const locale of LEGAL_LOCALES) {
        const shown = await getPublicLegalText({ document, locale }, visitor);
        expect(shown).toEqual({
          body: LEGAL_DEFAULTS[document][locale],
          version: null,
          publishedAt: null,
        });
      }
    }
  });

  it("is a valid text in every language, with known placeholders only", () => {
    for (const document of LEGAL_DOCUMENTS) {
      for (const locale of LEGAL_LOCALES) {
        const body = LEGAL_DEFAULTS[document][locale];
        expect(legalTextIssue(body, { publishing: true }), `${document}/${locale}`).toBeUndefined();
        expect(fillPlaceholders(body, PHARMACY_IDENTITY, locale)).not.toMatch(/\{\{/);
      }
    }
  });
});

describe("drafts, publishing and history", () => {
  it("publishes a draft, supersedes the previous version and keeps it", async () => {
    const owner = staff(["owner"]);
    expect(
      await saveLegalDraft(
        { document: "terms", bodies: BODIES, changeNote: "First", expectedRev: 0 },
        owner,
      ),
    ).toEqual({ version: 1, rev: 1 });
    // a second "new draft" is refused while one is open
    expect(
      await codeOf(
        saveLegalDraft(
          { document: "terms", bodies: BODIES, changeNote: "", expectedRev: 0 },
          owner,
        ),
      ),
    ).toBe("pharmacy.legal_draft_exists");
    // the draft is not public
    expect(
      (await getPublicLegalText({ document: "terms", locale: "en" }, visitor)).version,
    ).toBeNull();

    expect(await publishLegalDraft({ document: "terms", expectedRev: 1 }, owner)).toEqual({
      version: 1,
    });
    expect(await getPublicLegalText({ document: "terms", locale: "fr" }, visitor)).toEqual({
      body: BODIES.fr,
      version: 1,
      publishedAt: now,
    });

    const next = { ...BODIES, en: "## One\n\nNew text" };
    await saveLegalDraft(
      { document: "terms", bodies: next, changeNote: "Second", expectedRev: 0 },
      owner,
    );
    await publishLegalDraft({ document: "terms", expectedRev: 1 }, owner);
    expect((await getPublicLegalText({ document: "terms", locale: "en" }, visitor)).body).toBe(
      next.en,
    );

    const [terms] = await listLegalDocuments({}, owner);
    expect(terms?.versions.map((v) => [v.version, v.status])).toEqual([
      [2, "published"],
      [1, "superseded"],
    ]);
    expect((await getLegalVersion({ document: "terms", version: 1 }, owner))?.bodies).toEqual(
      BODIES,
    );
    expect((await getLegalVersion({ document: "terms", version: 0 }, owner))?.bodies).toEqual(
      LEGAL_DEFAULTS.terms,
    );

    const audit = await iso.sql<{ action: string; data: Record<string, unknown> }[]>`
      SELECT action, data FROM audit.events WHERE entity_type = 'legal_document' ORDER BY seq`;
    expect(audit.map((row) => row.action)).toEqual([
      "pharmacy.legal.draft_saved",
      "pharmacy.legal.published",
      "pharmacy.legal.draft_saved",
      "pharmacy.legal.published",
    ]);
    expect(audit[2]?.data).toEqual({ version: 2, rev: 1, changed: "en" });
    expect(audit[3]?.data).toEqual({ version: 2, previousVersion: 1 });
    expect(JSON.stringify(audit)).not.toContain("New text");
  });

  it("guards a draft against concurrent edits", async () => {
    const owner = staff(["owner"]);
    await saveLegalDraft(
      { document: "privacy", bodies: BODIES, changeNote: "", expectedRev: 0 },
      owner,
    );
    expect(
      await saveLegalDraft(
        { document: "privacy", bodies: BODIES, changeNote: "x", expectedRev: 1 },
        owner,
      ),
    ).toEqual({ version: 1, rev: 2 });
    expect(
      await codeOf(
        saveLegalDraft(
          { document: "privacy", bodies: BODIES, changeNote: "y", expectedRev: 1 },
          owner,
        ),
      ),
    ).toBe("pharmacy.legal_stale");
    expect(await codeOf(publishLegalDraft({ document: "privacy", expectedRev: 1 }, owner))).toBe(
      "pharmacy.legal_stale",
    );
  });

  it("publishes only a complete text, after a fresh passkey check", async () => {
    const owner = staff(["owner"]);
    await saveLegalDraft(
      { document: "cookies", bodies: { ...BODIES, de: "" }, changeNote: "", expectedRev: 0 },
      owner,
    );
    const refused = await publishLegalDraft({ document: "cookies", expectedRev: 1 }, owner).catch(
      (error: unknown) => error,
    );
    expect(isDomainError(refused) && refused.fields).toEqual([{ path: "de", code: "required" }]);
    await saveLegalDraft(
      { document: "cookies", bodies: BODIES, changeNote: "", expectedRev: 1 },
      owner,
    );
    expect(
      await codeOf(
        publishLegalDraft({ document: "cookies", expectedRev: 2 }, staff(["owner"], 30)),
      ),
    ).toBe("identity.fresh_mfa_required");
    expect(
      (await getPublicLegalText({ document: "cookies", locale: "nl" }, visitor)).version,
    ).toBeNull();
  });

  it("refuses unknown placeholders and unsafe links, even in a draft", async () => {
    const owner = staff(["owner"]);
    const refused = await saveLegalDraft(
      {
        document: "terms",
        bodies: { ...BODIES, nl: "{{iban}}", fr: "[x](javascript:alert(1))" },
        changeNote: "",
        expectedRev: 0,
      },
      owner,
    ).catch((error: unknown) => error);
    expect(isDomainError(refused) && refused.fields).toEqual([
      { path: "nl", code: "unknown_placeholder" },
      { path: "fr", code: "unsafe_link" },
    ]);
  });

  it("deletes a draft, never a published version", async () => {
    const owner = staff(["owner"]);
    await saveLegalDraft(
      { document: "terms", bodies: BODIES, changeNote: "", expectedRev: 0 },
      owner,
    );
    await publishLegalDraft({ document: "terms", expectedRev: 1 }, owner);
    expect(await codeOf(deleteLegalDraft({ document: "terms", expectedRev: 1 }, owner))).toBe(
      "pharmacy.legal_no_draft",
    );
    await saveLegalDraft(
      { document: "terms", bodies: BODIES, changeNote: "", expectedRev: 0 },
      owner,
    );
    expect(await deleteLegalDraft({ document: "terms", expectedRev: 1 }, owner)).toEqual({
      version: 2,
    });
    const [terms] = await listLegalDocuments({}, owner);
    expect(terms?.versions.map((v) => v.status)).toEqual(["published"]);
    // the number of a deleted draft is used again by the next one
    expect(
      await saveLegalDraft(
        { document: "terms", bodies: BODIES, changeNote: "", expectedRev: 0 },
        owner,
      ),
    ).toEqual({ version: 2, rev: 1 });
  });

  it("lets only the owner read the history or change a text", async () => {
    for (const roles of [["pharmacist_titular"], ["content_editor"], ["customer_service"]]) {
      const member = staff(roles);
      expect(await codeOf(listLegalDocuments({}, member)), roles[0]).toBe("kernel.forbidden");
      expect(
        await codeOf(
          saveLegalDraft(
            { document: "terms", bodies: BODIES, changeNote: "", expectedRev: 0 },
            member,
          ),
        ),
        roles[0],
      ).toBe("kernel.forbidden");
    }
  });
});
