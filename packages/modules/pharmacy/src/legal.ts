import { type Tx, command, conflict, notFound, query, validationFailed } from "@igs/kernel";
import { requireFreshMfa } from "@igs/module-identity";
import { PERMISSIONS } from "@igs/rbac";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";

import {
  LEGAL_BODY_MAX,
  LEGAL_CHANGE_NOTE_MAX,
  LEGAL_DOCUMENTS,
  LEGAL_LOCALES,
  type LegalBodies,
  type LegalDocument,
  type LegalLocale,
  type LegalVersionStatus,
  legalBodiesIssues,
} from "@igs/config";
import { PHARMACY_AUDIT } from "./audit";
import { LEGAL_DEFAULTS } from "./legal-defaults";
import { legalDocumentVersions } from "./schema";

/**
 * The shop's legal texts, versioned (see `legalDocumentVersions`). The owner writes a draft, publishes
 * it (a fresh passkey check), and the version it replaces is kept as `superseded` for good. Until a
 * version is published the shop shows the built-in draft in code (`LEGAL_DEFAULTS`), marked as such.
 * Permission: `storefront.pharmacy_details.manage` (the owner), like the rest of what the law makes
 * the pharmacy publish about itself.
 */

/** One version without its text: a line of the history. */
export interface LegalVersionSummary {
  readonly document: LegalDocument;
  readonly version: number;
  readonly status: LegalVersionStatus;
  readonly changeNote: string;
  readonly rev: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly updatedById: string;
  readonly publishedAt: Date | null;
  readonly publishedById: string | null;
}

export interface LegalVersion extends LegalVersionSummary {
  readonly bodies: LegalBodies;
}

/** A document's history, the newest version first. */
export interface LegalDocumentHistory {
  readonly document: LegalDocument;
  readonly versions: readonly LegalVersionSummary[];
  readonly published: LegalVersionSummary | null;
  readonly draft: LegalVersionSummary | null;
}

/** What the shop shows for one document in one language. */
export interface PublicLegalText {
  readonly body: string;
  /** `null` while nothing is published: the body is the built-in draft. */
  readonly version: number | null;
  readonly publishedAt: Date | null;
}

const documentSchema = z.enum(LEGAL_DOCUMENTS);
const localeSchema = z.enum(LEGAL_LOCALES);
const bodiesSchema = z.object({
  nl: z.string().max(LEGAL_BODY_MAX),
  fr: z.string().max(LEGAL_BODY_MAX),
  de: z.string().max(LEGAL_BODY_MAX),
  en: z.string().max(LEGAL_BODY_MAX),
});

type Row = typeof legalDocumentVersions.$inferSelect;
type Executor = Pick<Tx, "select">;

const summaryOf = (row: Row): LegalVersionSummary => ({
  document: row.document as LegalDocument,
  version: row.version,
  status: row.status,
  changeNote: row.changeNote,
  rev: row.rev,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
  updatedById: row.updatedById,
  publishedAt: row.publishedAt,
  publishedById: row.publishedById,
});

const bodiesOf = (row: Row): LegalBodies => ({
  nl: row.bodyNl,
  fr: row.bodyFr,
  de: row.bodyDe,
  en: row.bodyEn,
});

const columnsOf = (bodies: LegalBodies) => ({
  bodyNl: bodies.nl,
  bodyFr: bodies.fr,
  bodyDe: bodies.de,
  bodyEn: bodies.en,
});

async function rowsOf(db: Executor, document: LegalDocument): Promise<Row[]> {
  return db
    .select()
    .from(legalDocumentVersions)
    .where(eq(legalDocumentVersions.document, document))
    .orderBy(desc(legalDocumentVersions.version));
}

async function rowWith(
  db: Executor,
  document: LegalDocument,
  status: LegalVersionStatus,
): Promise<Row | undefined> {
  const [row] = await db
    .select()
    .from(legalDocumentVersions)
    .where(
      and(eq(legalDocumentVersions.document, document), eq(legalDocumentVersions.status, status)),
    )
    .limit(1);
  return row;
}

/**
 * The text the shop shows (public: anyone may read the shop's legal pages): the published version
 * in that language, or the built-in draft while nothing is published. Placeholders are left in; the
 * page fills them with the pharmacy's details (`fillPlaceholders`).
 */
export const getPublicLegalText = query({
  name: "pharmacy.legal.public",
  input: z.object({ document: documentSchema, locale: localeSchema }),
  permission: "public",
  async handler({ input, ctx }): Promise<PublicLegalText> {
    const row = await rowWith(ctx.tx, input.document, "published");
    if (!row)
      return {
        body: LEGAL_DEFAULTS[input.document][input.locale],
        version: null,
        publishedAt: null,
      };
    return {
      body: bodiesOf(row)[input.locale],
      version: row.version,
      publishedAt: row.publishedAt,
    };
  },
});

/** Every document's history, for the back-office's overview. */
export const listLegalDocuments = query({
  name: "pharmacy.legal.list",
  input: z.object({}),
  permission: PERMISSIONS.storefront.pharmacyDetailsManage,
  async handler({ ctx }): Promise<LegalDocumentHistory[]> {
    const rows = await ctx.tx
      .select()
      .from(legalDocumentVersions)
      .orderBy(desc(legalDocumentVersions.version));
    return LEGAL_DOCUMENTS.map((document) => {
      const versions = rows.filter((row) => row.document === document).map(summaryOf);
      return {
        document,
        versions,
        published: versions.find((v) => v.status === "published") ?? null,
        draft: versions.find((v) => v.status === "draft") ?? null,
      };
    });
  },
});

/**
 * One version with its text. `version: 0` is the built-in draft (what a first version starts from);
 * `undefined` when that version does not exist.
 */
export const getLegalVersion = query({
  name: "pharmacy.legal.get",
  input: z.object({ document: documentSchema, version: z.number().int().min(0) }),
  permission: PERMISSIONS.storefront.pharmacyDetailsManage,
  async handler({ input, ctx }): Promise<LegalVersion | undefined> {
    if (input.version === 0) return builtInVersion(input.document);
    const [row] = await ctx.tx
      .select()
      .from(legalDocumentVersions)
      .where(
        and(
          eq(legalDocumentVersions.document, input.document),
          eq(legalDocumentVersions.version, input.version),
        ),
      )
      .limit(1);
    return row ? { ...summaryOf(row), bodies: bodiesOf(row) } : undefined;
  },
});

/** The built-in draft as a version 0, never saved. */
export function builtInVersion(document: LegalDocument): LegalVersion {
  const epoch = new Date(0);
  return {
    document,
    version: 0,
    status: "superseded",
    changeNote: "Built-in draft text",
    rev: 0,
    createdAt: epoch,
    updatedAt: epoch,
    updatedById: "system",
    publishedAt: null,
    publishedById: null,
    bodies: LEGAL_DEFAULTS[document],
  };
}

function refuseIssues(bodies: LegalBodies, publishing: boolean): void {
  const issues = legalBodiesIssues(bodies, { publishing });
  const fields = Object.entries(issues).map(([locale, code]) => ({ path: locale, code }));
  if (fields.length > 0) throw validationFailed("pharmacy.legal_invalid", fields);
}

const lock = (tx: Tx, document: LegalDocument) =>
  tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`pharmacy.legal.${document}`}))`);

const changedLocales = (before: LegalBodies | undefined, after: LegalBodies): string =>
  LEGAL_LOCALES.filter((locale) => before?.[locale] !== after[locale]).join(",");

/**
 * Saves the document's draft. `expectedRev: 0` starts a new draft (refused while one exists:
 * `pharmacy.legal_draft_exists`), numbered after the newest version; any other value edits the open
 * draft and must be its current `rev` (`pharmacy.legal_stale`: someone saved in between). A draft
 * may leave a language empty; placeholders must be known and links safe (`pharmacy.legal_invalid`,
 * one issue per language). Audited with the version and the languages that changed, never the text.
 */
export const saveLegalDraft = command({
  name: "pharmacy.legal.draft_save",
  input: z.object({
    document: documentSchema,
    bodies: bodiesSchema,
    changeNote: z.string().max(LEGAL_CHANGE_NOTE_MAX),
    expectedRev: z.number().int().min(0),
  }),
  output: z.object({ version: z.number().int(), rev: z.number().int() }),
  permission: PERMISSIONS.storefront.pharmacyDetailsManage,
  async handler({ input, ctx }) {
    refuseIssues(input.bodies, false);
    await lock(ctx.tx, input.document);
    const rows = await rowsOf(ctx.tx, input.document);
    const draft = rows.find((row) => row.status === "draft");
    const by = { updatedByType: ctx.actor.type, updatedById: ctx.actor.id, updatedAt: ctx.now };

    let saved: { version: number; rev: number };
    if (input.expectedRev === 0) {
      if (draft) throw conflict("pharmacy.legal_draft_exists", { version: draft.version });
      const version = (rows[0]?.version ?? 0) + 1;
      await ctx.tx.insert(legalDocumentVersions).values({
        document: input.document,
        version,
        status: "draft",
        ...columnsOf(input.bodies),
        changeNote: input.changeNote,
        createdByType: ctx.actor.type,
        createdById: ctx.actor.id,
        createdAt: ctx.now,
        ...by,
      });
      saved = { version, rev: 1 };
    } else {
      if (!draft || draft.rev !== input.expectedRev) {
        throw conflict("pharmacy.legal_stale", { currentRev: draft?.rev ?? 0 });
      }
      await ctx.tx
        .update(legalDocumentVersions)
        .set({
          ...columnsOf(input.bodies),
          changeNote: input.changeNote,
          rev: draft.rev + 1,
          ...by,
        })
        .where(eq(legalDocumentVersions.id, draft.id));
      saved = { version: draft.version, rev: draft.rev + 1 };
    }
    const previous = draft ?? rows.find((row) => row.status === "published");
    await ctx.audit.record({
      action: PHARMACY_AUDIT.legalDraftSaved,
      entityType: "legal_document",
      entityId: input.document,
      data: {
        version: saved.version,
        rev: saved.rev,
        changed: changedLocales(previous ? bodiesOf(previous) : undefined, input.bodies),
      },
    });
    return saved;
  },
});

/**
 * Publishes the open draft: the shop shows it from now on, and the version it replaces becomes
 * `superseded` (kept for good). Every language must be filled in (`pharmacy.legal_invalid`); needs
 * the draft's current `rev` and a fresh passkey check (`identity.fresh_mfa_required`, checked after
 * the text so a refused attempt changes nothing).
 */
export const publishLegalDraft = command({
  name: "pharmacy.legal.publish",
  input: z.object({ document: documentSchema, expectedRev: z.number().int().min(1) }),
  output: z.object({ version: z.number().int() }),
  permission: PERMISSIONS.storefront.pharmacyDetailsManage,
  async handler({ input, ctx }) {
    await lock(ctx.tx, input.document);
    const draft = await rowWith(ctx.tx, input.document, "draft");
    if (!draft) throw notFound("pharmacy.legal_no_draft");
    if (draft.rev !== input.expectedRev) {
      throw conflict("pharmacy.legal_stale", { currentRev: draft.rev });
    }
    refuseIssues(bodiesOf(draft), true);
    requireFreshMfa(ctx);

    const previous = await rowWith(ctx.tx, input.document, "published");
    if (previous) {
      await ctx.tx
        .update(legalDocumentVersions)
        .set({ status: "superseded" })
        .where(eq(legalDocumentVersions.id, previous.id));
    }
    await ctx.tx
      .update(legalDocumentVersions)
      .set({
        status: "published",
        publishedByType: ctx.actor.type,
        publishedById: ctx.actor.id,
        publishedAt: ctx.now,
      })
      .where(eq(legalDocumentVersions.id, draft.id));
    await ctx.audit.record({
      action: PHARMACY_AUDIT.legalPublished,
      entityType: "legal_document",
      entityId: input.document,
      data: { version: draft.version, previousVersion: previous?.version ?? null },
    });
    return { version: draft.version };
  },
});

/**
 * Throws the open draft away. Only a draft can be deleted: a published or superseded version is a
 * record of what the shop showed and is never changed or deleted.
 */
export const deleteLegalDraft = command({
  name: "pharmacy.legal.draft_delete",
  input: z.object({ document: documentSchema, expectedRev: z.number().int().min(1) }),
  output: z.object({ version: z.number().int() }),
  permission: PERMISSIONS.storefront.pharmacyDetailsManage,
  async handler({ input, ctx }) {
    await lock(ctx.tx, input.document);
    const draft = await rowWith(ctx.tx, input.document, "draft");
    if (!draft) throw notFound("pharmacy.legal_no_draft");
    if (draft.rev !== input.expectedRev) {
      throw conflict("pharmacy.legal_stale", { currentRev: draft.rev });
    }
    await ctx.tx.delete(legalDocumentVersions).where(eq(legalDocumentVersions.id, draft.id));
    await ctx.audit.record({
      action: PHARMACY_AUDIT.legalDraftDeleted,
      entityType: "legal_document",
      entityId: input.document,
      data: { version: draft.version },
    });
    return { version: draft.version };
  },
});

export type { LegalLocale, LegalVersionStatus };
