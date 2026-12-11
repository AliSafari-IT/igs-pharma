import { createHash } from "node:crypto";

import { type Tx, command, conflict, notFound, query, validationFailed } from "@igs/kernel";
import { PERMISSIONS } from "@igs/rbac";
import { and, eq, gt, inArray, isNull, lt, lte, notInArray, or, sql } from "drizzle-orm";
import { z } from "zod";

import {
  PROMO_AUDIENCES,
  PROMO_LIMITS,
  PROMO_LOCALES,
  type PromoAudience,
  type PromoContent,
  type PromoLocale,
  type PromoLocaleText,
  type PromoTexts,
  type PublicPromo,
  STARTER_TEXTS,
  hasVideoTrack,
  isLive,
  resolvePublicPromo,
  sniffVideoType,
  validatePromo,
} from "@igs/config";
import { PROMO_AUDIT } from "./audit";
import { promoMedia, promoTexts, promos } from "./schema";

type Executor = Pick<Tx, "select">;

/** An uploaded video as the form shows it (the bytes stay in the database). */
export interface PromoMediaInfo {
  readonly id: string;
  readonly contentType: string;
  readonly byteSize: number;
}

/** The promo as the back-office edits it. */
export interface PromoAdminView extends PromoContent {
  readonly audience: PromoAudience;
  /** `true` while nothing was ever saved: the starter copy is shown, the promo is off. */
  readonly isDefault: boolean;
  readonly contentVersion: number;
  /** The row's version for the optimistic check (0: never saved). */
  readonly rev: number;
  readonly updatedAt: Date | null;
  /** Every video the promo points at. */
  readonly media: readonly PromoMediaInfo[];
}

const emptyText = (): PromoLocaleText => ({ title: "", text: "", buttonText: "", mediaId: null });

async function loadContent(
  db: Executor,
  audience: PromoAudience,
): Promise<{
  readonly row: typeof promos.$inferSelect;
  readonly content: PromoContent;
  readonly media: readonly PromoMediaInfo[];
} | null> {
  const [row] = await db.select().from(promos).where(eq(promos.audience, audience)).limit(1);
  if (!row) return null;
  const rows = await db.select().from(promoTexts).where(eq(promoTexts.promoId, row.id));
  const texts = Object.fromEntries(PROMO_LOCALES.map((l) => [l, emptyText()])) as Record<
    PromoLocale,
    PromoLocaleText
  >;
  for (const r of rows) {
    texts[r.locale as PromoLocale] = {
      title: r.title,
      text: r.body,
      buttonText: r.buttonText,
      mediaId: r.mediaId,
    };
  }
  const mediaIds = [
    ...new Set([row.defaultMediaId, ...rows.map((r) => r.mediaId)].filter((v): v is string => !!v)),
  ];
  const media =
    mediaIds.length === 0
      ? []
      : await db
          .select({
            id: promoMedia.id,
            contentType: promoMedia.contentType,
            byteSize: promoMedia.byteSize,
          })
          .from(promoMedia)
          .where(inArray(promoMedia.id, mediaIds));
  return {
    row,
    content: {
      enabled: row.enabled,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      defaultMediaId: row.defaultMediaId,
      linkUrl: row.linkUrl,
      texts: texts as PromoTexts,
    },
    media,
  };
}

const audienceSchema = z.enum(PROMO_AUDIENCES);

/** The promo for the back-office form (`storefront.promo.manage`). Off, with the starter copy, until first saved. */
export const getPromoAdmin = query({
  name: "promo.promo.get",
  input: z.object({ audience: audienceSchema.default("storefront") }),
  permission: PERMISSIONS.storefront.promoManage,
  async handler({ input, ctx }): Promise<PromoAdminView> {
    const loaded = await loadContent(ctx.tx, input.audience);
    if (!loaded) {
      return {
        audience: input.audience,
        isDefault: true,
        enabled: false,
        startsAt: null,
        endsAt: null,
        defaultMediaId: null,
        linkUrl: "/search",
        texts: STARTER_TEXTS,
        contentVersion: 1,
        rev: 0,
        updatedAt: null,
        media: [],
      };
    }
    return {
      audience: input.audience,
      isDefault: false,
      ...loaded.content,
      contentVersion: loaded.row.contentVersion,
      rev: loaded.row.rev,
      updatedAt: loaded.row.updatedAt,
      media: loaded.media,
    };
  },
});

/**
 * What a visitor sees: the live promo in their language, or `null` (off, outside its window, no
 * video, nothing saved). PUBLIC data; the storefront caches it for a few minutes. Missing translations
 * and videos fall back to Dutch.
 */
export const getPublicPromo = query({
  name: "promo.promo.public",
  input: z.object({ locale: z.enum(PROMO_LOCALES) }),
  permission: "public",
  async handler({ input, ctx }): Promise<PublicPromo | null> {
    const loaded = await loadContent(ctx.tx, "storefront");
    if (!loaded || !isLive(loaded.content, ctx.now)) return null;
    return resolvePublicPromo(loaded.content, loaded.row.contentVersion, input.locale);
  },
});

const localeText = z.object({
  title: z.string().max(1000),
  text: z.string().max(1000),
  buttonText: z.string().max(1000),
  mediaId: z.uuid().nullable(),
});

/**
 * Saves the promo (owner, titular pharmacist). One transaction under an advisory lock; `expectedRev`
 * must be the version the form was opened on (`promo.promo_stale`, 409). Turning it on needs the Dutch
 * title and text and a video; every field is checked again here whatever the form did. Errors:
 * `promo.promo_invalid` (one issue per field), `promo.media_not_found`.
 */
export const setPromo = command({
  name: "promo.promo.set",
  input: z.object({
    audience: audienceSchema.default("storefront"),
    enabled: z.boolean(),
    startsAt: z.coerce.date().nullable(),
    endsAt: z.coerce.date().nullable(),
    defaultMediaId: z.uuid().nullable(),
    linkUrl: z.string().max(1000),
    texts: z.object({
      nl: localeText,
      fr: localeText,
      de: localeText,
      en: localeText,
    }),
    expectedRev: z.number().int().min(0),
  }),
  output: z.object({ rev: z.number().int() }),
  permission: PERMISSIONS.storefront.promoManage,
  async handler({ input, ctx }) {
    const content: PromoContent = {
      enabled: input.enabled,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      defaultMediaId: input.defaultMediaId,
      linkUrl: input.linkUrl.trim(),
      texts: Object.fromEntries(
        PROMO_LOCALES.map((l) => [
          l,
          {
            title: input.texts[l].title.trim(),
            text: input.texts[l].text.trim(),
            buttonText: input.texts[l].buttonText.trim(),
            mediaId: input.texts[l].mediaId,
          },
        ]),
      ) as PromoTexts,
    };
    const issues = validatePromo(content);
    if (issues.length > 0) throw validationFailed("promo.promo_invalid", [...issues]);

    await ctx.tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('promo.promo'))`);
    const current = await loadContent(ctx.tx, input.audience);
    const currentRev = current?.row.rev ?? 0;
    if (input.expectedRev !== currentRev) {
      throw conflict("promo.promo_stale", { currentVersion: currentRev });
    }

    const wanted = [
      ...new Set(
        [content.defaultMediaId, ...PROMO_LOCALES.map((l) => content.texts[l].mediaId)].filter(
          (v): v is string => !!v,
        ),
      ),
    ];
    if (wanted.length > 0) {
      const found = await ctx.tx
        .select({ id: promoMedia.id })
        .from(promoMedia)
        .where(inArray(promoMedia.id, wanted));
      if (found.length !== wanted.length) throw notFound("promo.media_not_found");
    }

    const values = {
      enabled: content.enabled,
      startsAt: content.startsAt,
      endsAt: content.endsAt,
      defaultMediaId: content.defaultMediaId,
      linkUrl: content.linkUrl,
      updatedByType: ctx.actor.type,
      updatedById: ctx.actor.id,
      updatedAt: ctx.now,
    };
    const [saved] = await ctx.tx
      .insert(promos)
      .values({ audience: input.audience, ...values })
      .onConflictDoUpdate({
        target: promos.audience,
        set: { ...values, rev: sql`${promos.rev} + 1` },
      })
      .returning({ id: promos.id, rev: promos.rev });
    if (!saved) throw new Error("promo.promo.set: the upsert returned no row");
    for (const locale of PROMO_LOCALES) {
      const t = content.texts[locale];
      const row = { title: t.title, body: t.text, buttonText: t.buttonText, mediaId: t.mediaId };
      await ctx.tx
        .insert(promoTexts)
        .values({ promoId: saved.id, locale, ...row })
        .onConflictDoUpdate({ target: [promoTexts.promoId, promoTexts.locale], set: row });
    }

    // forget uploads nothing points at any more (a day's grace for one just uploaded and not yet saved)
    const keep = await ctx.tx
      .select({ id: promos.defaultMediaId })
      .from(promos)
      .where(sql`${promos.defaultMediaId} IS NOT NULL`);
    const keepText = await ctx.tx
      .select({ id: promoTexts.mediaId })
      .from(promoTexts)
      .where(sql`${promoTexts.mediaId} IS NOT NULL`);
    const referenced = [...keep, ...keepText].map((r) => r.id).filter((v): v is string => !!v);
    await ctx.tx
      .delete(promoMedia)
      .where(
        and(
          lt(promoMedia.createdAt, new Date(ctx.now.getTime() - 24 * 60 * 60 * 1000)),
          referenced.length > 0 ? notInArray(promoMedia.id, referenced) : undefined,
        ),
      );

    const before = current?.content;
    const changedNames: string[] = [];
    const diff = (name: string, a: unknown, b: unknown) => {
      if (JSON.stringify(a) !== JSON.stringify(b)) changedNames.push(name);
    };
    diff("enabled", before?.enabled ?? false, content.enabled);
    diff("startsAt", before?.startsAt ?? null, content.startsAt);
    diff("endsAt", before?.endsAt ?? null, content.endsAt);
    diff("video", before?.defaultMediaId ?? null, content.defaultMediaId);
    diff("link", before?.linkUrl ?? "", content.linkUrl);
    for (const locale of PROMO_LOCALES) {
      diff(`texts.${locale}`, before?.texts[locale] ?? emptyText(), content.texts[locale]);
    }
    await ctx.audit.record({
      action: PROMO_AUDIT.promoSet,
      entityType: "promo",
      entityId: saved.id,
      data: {
        audience: input.audience,
        enabled: content.enabled,
        previousEnabled: before?.enabled ?? false,
        changed: changedNames.join(","),
        rev: saved.rev,
      },
    });
    return { rev: saved.rev };
  },
});

/** "Show again to everyone": raises the version visitors remember, so everyone sees the promo once more. */
export const bumpPromoVersion = command({
  name: "promo.promo.bump",
  input: z.object({
    audience: audienceSchema.default("storefront"),
    expectedRev: z.number().int().min(0),
  }),
  output: z.object({ contentVersion: z.number().int(), rev: z.number().int() }),
  permission: PERMISSIONS.storefront.promoManage,
  async handler({ input, ctx }) {
    await ctx.tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('promo.promo'))`);
    const [row] = await ctx.tx
      .select({ id: promos.id, rev: promos.rev })
      .from(promos)
      .where(eq(promos.audience, input.audience))
      .limit(1);
    if (!row) throw notFound("promo.promo_not_found");
    if (input.expectedRev !== row.rev)
      throw conflict("promo.promo_stale", { currentVersion: row.rev });
    const [bumped] = await ctx.tx
      .update(promos)
      .set({
        contentVersion: sql`${promos.contentVersion} + 1`,
        rev: sql`${promos.rev} + 1`,
        updatedByType: ctx.actor.type,
        updatedById: ctx.actor.id,
        updatedAt: ctx.now,
      })
      .where(eq(promos.id, row.id))
      .returning({ contentVersion: promos.contentVersion, rev: promos.rev });
    if (!bumped) throw new Error("promo.promo.bump: the update returned no row");
    await ctx.audit.record({
      action: PROMO_AUDIT.promoBump,
      entityType: "promo",
      entityId: row.id,
      data: { audience: input.audience, contentVersion: bumped.contentVersion, rev: bumped.rev },
    });
    return bumped;
  },
});

/**
 * Stores an uploaded video. The server decides what the file is from its first bytes and its size
 * (never the browser's file name or declared type): MP4, WebM or MOV, 1 byte to 50 MB. Errors:
 * `promo.media_invalid` (`size` | `type`).
 */
export const uploadPromoMedia = command({
  name: "promo.media.upload",
  input: z.object({ data: z.instanceof(Uint8Array) }),
  output: z.object({ id: z.string(), contentType: z.string(), byteSize: z.number().int() }),
  permission: PERMISSIONS.storefront.promoManage,
  async handler({ input, ctx }) {
    const size = input.data.byteLength;
    if (size < 1 || size > PROMO_LIMITS.mediaBytes) {
      throw validationFailed("promo.media_invalid", [{ path: "file", code: "size" }]);
    }
    const contentType = sniffVideoType(input.data);
    if (contentType === null) {
      throw validationFailed("promo.media_invalid", [{ path: "file", code: "type" }]);
    }
    // a file that starts like a video but holds none (cut off, sound only) is refused too
    if (!hasVideoTrack(input.data, contentType)) {
      throw validationFailed("promo.media_invalid", [{ path: "file", code: "no_video" }]);
    }
    const sha256 = createHash("sha256").update(input.data).digest("hex");
    const [row] = await ctx.tx
      .insert(promoMedia)
      .values({
        contentType,
        byteSize: size,
        sha256,
        data: Buffer.from(input.data.buffer, input.data.byteOffset, size),
        createdByType: ctx.actor.type,
        createdById: ctx.actor.id,
        createdAt: ctx.now,
      })
      .returning({ id: promoMedia.id });
    if (!row) throw new Error("promo.media.upload: the insert returned no row");
    await ctx.audit.record({
      action: PROMO_AUDIT.mediaUpload,
      entityType: "promo_media",
      entityId: row.id,
      data: { contentType, byteSize: size, sha256 },
    });
    return { id: row.id, contentType, byteSize: size };
  },
});

/** A slice of a video (HTTP Range), with what a response needs. */
export interface PromoMediaSlice {
  readonly contentType: string;
  readonly byteSize: number;
  readonly sha256: string;
  readonly start: number;
  readonly end: number;
  readonly bytes: Buffer;
}

async function readSlice(
  db: Executor,
  id: string,
  range: { readonly start: number; readonly end: number | null } | null,
  onlyPublished: boolean,
  now: Date,
): Promise<PromoMediaSlice | null> {
  const [meta] = await db
    .select({
      contentType: promoMedia.contentType,
      byteSize: promoMedia.byteSize,
      sha256: promoMedia.sha256,
    })
    .from(promoMedia)
    .where(eq(promoMedia.id, id))
    .limit(1);
  if (!meta) return null;
  if (onlyPublished) {
    // only a video of a promo that is switched on is public: a draft's video is not
    const [live] = await db
      .select({ id: promos.id })
      .from(promos)
      .leftJoin(promoTexts, eq(promoTexts.promoId, promos.id))
      .where(
        and(
          eq(promos.enabled, true),
          or(isNull(promos.startsAt), lte(promos.startsAt, now)),
          or(isNull(promos.endsAt), gt(promos.endsAt, now)),
          or(eq(promos.defaultMediaId, id), eq(promoTexts.mediaId, id)),
        ),
      )
      .limit(1);
    if (!live) return null;
  }
  const start = Math.min(range?.start ?? 0, meta.byteSize - 1);
  const end = Math.min(range?.end ?? meta.byteSize - 1, meta.byteSize - 1);
  const [slice] = await db
    .select({
      bytes: sql<Buffer>`substring(${promoMedia.data} from ${start + 1} for ${end - start + 1})`,
    })
    .from(promoMedia)
    .where(eq(promoMedia.id, id))
    .limit(1);
  if (!slice) return null;
  return { ...meta, start, end, bytes: slice.bytes };
}

const rangeInput = z.object({
  id: z.uuid(),
  start: z.number().int().min(0).default(0),
  end: z.number().int().min(0).nullable().default(null),
});

/** A slice of a video for the visitors' player (PUBLIC, but only a live promo's videos). `null`: not found. */
export const readPublicPromoMedia = query({
  name: "promo.media.public",
  input: rangeInput,
  permission: "public",
  async handler({ input, ctx }): Promise<PromoMediaSlice | null> {
    return readSlice(ctx.tx, input.id, { start: input.start, end: input.end }, true, ctx.now);
  },
});

/** A slice of any uploaded video, for the back-office preview of a draft. */
export const readPromoMedia = query({
  name: "promo.media.read",
  input: rangeInput,
  permission: PERMISSIONS.storefront.promoManage,
  async handler({ input, ctx }): Promise<PromoMediaSlice | null> {
    return readSlice(ctx.tx, input.id, { start: input.start, end: input.end }, false, ctx.now);
  },
});

/** The size and type of a video without its bytes (used to answer a Range request). */
export const getPublicPromoMediaMeta = query({
  name: "promo.media.public_meta",
  input: z.object({ id: z.uuid() }),
  permission: "public",
  async handler({
    input,
    ctx,
  }): Promise<{ contentType: string; byteSize: number; sha256: string } | null> {
    const slice = await readSlice(ctx.tx, input.id, { start: 0, end: 0 }, true, ctx.now);
    return slice
      ? { contentType: slice.contentType, byteSize: slice.byteSize, sha256: slice.sha256 }
      : null;
  },
});
