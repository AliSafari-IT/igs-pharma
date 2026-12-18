import { createHash } from "node:crypto";

import {
  EMAIL_IMAGE_LIMITS,
  EMAIL_LOGO_CID,
  type EmailImageType,
  type EmailLogoMode,
  type EmailLook,
  type EmailTone,
  cleanEmailImageName,
  emailLogoDataUrl,
  isEmailLogoMode,
  isEmailTone,
  sniffEmailImage,
} from "@igs/config";
import { type Tx, command, conflict, notFound, query, validationFailed } from "@igs/kernel";
import { PERMISSIONS } from "@igs/rbac";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { MESSAGING_AUDIT } from "./audit";
import { images, templates } from "./schema";

type Reader = Pick<Tx, "select">;

/** An uploaded logo in the e-mail centre's list. */
export interface EmailImageSummary {
  readonly id: string;
  readonly filename: string;
  readonly contentType: EmailImageType;
  readonly byteSize: number;
  readonly width: number;
  readonly height: number;
  /** Templates (not archived) that show it. */
  readonly usedBy: number;
  readonly createdAt: Date;
}

/** An image with its bytes, for the preview, the editor's thumbnails and the worker. */
export interface EmailImage {
  readonly id: string;
  readonly filename: string;
  readonly contentType: EmailImageType;
  readonly width: number;
  readonly height: number;
  readonly sha256: string;
  readonly data: Buffer;
}

/**
 * Uploads a logo image: PNG, JPEG or GIF (what the bytes are, never what the browser said), at most
 * 512 KB and 16 to 2000 pixels a side (`messaging.image_invalid`: `file.size`, `file.type`,
 * `file.dimensions`). The same bytes uploaded again give the image already in the list.
 */
export const uploadEmailImage = command({
  name: "messaging.image.upload",
  input: z.object({ data: z.instanceof(Uint8Array), filename: z.string().max(1000) }),
  output: z.object({
    id: z.string(),
    filename: z.string(),
    contentType: z.string(),
    byteSize: z.number().int(),
    width: z.number().int(),
    height: z.number().int(),
  }),
  permission: PERMISSIONS.messaging.templatesManage,
  async handler({ input, ctx }) {
    const size = input.data.byteLength;
    if (size < 1 || size > EMAIL_IMAGE_LIMITS.bytes) {
      throw validationFailed("messaging.image_invalid", [{ path: "file", code: "size" }]);
    }
    const sniffed = sniffEmailImage(input.data);
    if (!sniffed)
      throw validationFailed("messaging.image_invalid", [{ path: "file", code: "type" }]);
    const { contentType, width, height } = sniffed;
    const side = (n: number) => n >= EMAIL_IMAGE_LIMITS.minSide && n <= EMAIL_IMAGE_LIMITS.maxSide;
    if (!side(width) || !side(height)) {
      throw validationFailed("messaging.image_invalid", [{ path: "file", code: "dimensions" }]);
    }
    const sha256 = createHash("sha256").update(input.data).digest("hex");
    const filename = cleanEmailImageName(input.filename, contentType);
    const [same] = await ctx.tx
      .select({ id: images.id, filename: images.filename })
      .from(images)
      .where(and(eq(images.sha256, sha256), eq(images.archived, false)))
      .limit(1);
    const [row] = same
      ? [same]
      : await ctx.tx
          .insert(images)
          .values({
            filename,
            contentType,
            byteSize: size,
            width,
            height,
            sha256,
            data: Buffer.from(input.data.buffer, input.data.byteOffset, size),
            createdByType: ctx.actor.type,
            createdById: ctx.actor.id,
            createdAt: ctx.now,
          })
          .returning({ id: images.id, filename: images.filename });
    if (!row) throw new Error("messaging.image.upload: the insert returned no row");
    await ctx.audit.record({
      action: MESSAGING_AUDIT.imageUpload,
      entityType: "mail_image",
      entityId: row.id,
      data: { contentType, byteSize: size, width, height, sha256 },
    });
    return { id: row.id, filename: row.filename, contentType, byteSize: size, width, height };
  },
});

/** The uploaded logos still in the list, newest first, with how many templates show each. */
export const listEmailImages = query({
  name: "messaging.image.list",
  input: z.object({}),
  permission: PERMISSIONS.messaging.read,
  async handler({ ctx }): Promise<EmailImageSummary[]> {
    const rows = await ctx.tx
      .select({
        id: images.id,
        filename: images.filename,
        contentType: images.contentType,
        byteSize: images.byteSize,
        width: images.width,
        height: images.height,
        createdAt: images.createdAt,
        // spelled out: inside a subquery the column names alone would read as the templates' own
        usedBy: sql<number>`(SELECT count(*)::int FROM messaging.templates t WHERE t.logo_image_id = messaging.images.id AND NOT t.archived)`,
      })
      .from(images)
      .where(eq(images.archived, false))
      .orderBy(desc(images.createdAt), desc(images.id));
    return rows.map((r) => ({ ...r, contentType: r.contentType as EmailImageType }));
  },
});

/** One image with its bytes (`messaging.image_not_found`); archived ones too (old mails show them). */
export const getEmailImage = query({
  name: "messaging.image.get",
  input: z.object({ id: z.uuid() }),
  permission: PERMISSIONS.messaging.read,
  async handler({ input, ctx }): Promise<EmailImage> {
    const image = await loadEmailImage(ctx.tx, input.id);
    if (!image) throw notFound("messaging.image_not_found");
    return image;
  },
});

/**
 * Takes an image off the list. Refused while a template shows it (`messaging.image_in_use`): pick
 * another logo there first. The bytes stay: a sent mail's record may point at them.
 */
export const archiveEmailImage = command({
  name: "messaging.image.archive",
  input: z.object({ id: z.uuid() }),
  permission: PERMISSIONS.messaging.templatesManage,
  async handler({ input, ctx }) {
    const [row] = await ctx.tx
      .select({ archived: images.archived })
      .from(images)
      .where(eq(images.id, input.id))
      .for("update");
    if (!row) throw notFound("messaging.image_not_found");
    if (row.archived) return { archived: true };
    const [used] = await ctx.tx
      .select({ id: templates.id })
      .from(templates)
      .where(and(eq(templates.logoImageId, input.id), eq(templates.archived, false)))
      .limit(1);
    if (used) throw conflict("messaging.image_in_use");
    await ctx.tx.update(images).set({ archived: true }).where(eq(images.id, input.id));
    await ctx.audit.record({
      action: MESSAGING_AUDIT.imageArchive,
      entityType: "mail_image",
      entityId: input.id,
      data: {},
    });
    return { archived: true };
  },
});

/** An image is never changed once stored, so its bytes can be kept in memory (a few, small). */
const cache = new Map<string, EmailImage>();
const CACHE_SIZE = 16;

/** The image, or `null` when there is none with this id. */
export async function loadEmailImage(db: Reader, id: string): Promise<EmailImage | null> {
  const hit = cache.get(id);
  if (hit) return hit;
  const [row] = await db
    .select({
      id: images.id,
      filename: images.filename,
      contentType: images.contentType,
      width: images.width,
      height: images.height,
      sha256: images.sha256,
      data: images.data,
    })
    .from(images)
    .where(eq(images.id, id));
  if (!row) return null;
  const image: EmailImage = { ...row, contentType: row.contentType as EmailImageType };
  if (cache.size >= CACHE_SIZE) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(id, image);
  return image;
}

/** The content id of an uploaded logo in a sent mail. */
export const emailImageCid = (id: string): string => `logo-${id}@igs-pharma.be`;

/**
 * The logo's place in a sent mail: the worker attaches the image under this content id (a mail
 * client shows it without loading anything from the web).
 */
export const EMAIL_LOGO_SRC = `cid:${EMAIL_LOGO_CID}`;

/** How a template looks, as stored. */
export interface TemplateLook extends EmailLook {
  readonly tone: EmailTone;
  readonly logoMode: EmailLogoMode;
  /** The uploaded image when `logoMode` is `custom`. */
  readonly logoImageId: string | null;
}

/** A template's look as stored; a value the checks would refuse reads as the default. */
export function lookOf(row: {
  readonly tone: string;
  readonly logoMode: string;
  readonly logoImageId: string | null;
  readonly logoSize: number;
}): TemplateLook {
  const logoMode = isEmailLogoMode(row.logoMode) ? row.logoMode : "default";
  return {
    tone: isEmailTone(row.tone) ? row.tone : "none",
    logoMode: logoMode === "custom" && !row.logoImageId ? "default" : logoMode,
    logoImageId: row.logoImageId,
    logoSize: row.logoSize,
  };
}

/** An image sent inside one mail, shown by content id (the shape of `@igs/mail`'s `InlineImage`). */
export interface MailInlineImage {
  readonly cid: string;
  readonly filename: string;
  readonly contentType: string;
  readonly base64: string;
}

/** What the renderer needs for the logo, and the image to send with the mail. */
export interface ResolvedLogo {
  readonly logoSrc?: string;
  readonly logoNatural?: { readonly width: number; readonly height: number };
  /** An uploaded logo to attach; the IGS-Pharma mark is attached by the mailer itself. */
  readonly inlineImages: readonly MailInlineImage[];
}

/**
 * The logo of a template: `cid:` for a sent mail, a `data:` URL for the back-office preview. An
 * uploaded image that is gone (it never is, but a restore could lose it) falls back to the
 * IGS-Pharma mark, so a mail never shows a broken picture.
 */
export async function resolveLogo(
  db: Reader,
  look: Pick<TemplateLook, "logoMode" | "logoImageId">,
  as: "cid" | "data",
): Promise<ResolvedLogo> {
  if (look.logoMode === "none") return { inlineImages: [] };
  if (look.logoMode === "custom" && look.logoImageId) {
    const image = await loadEmailImage(db, look.logoImageId);
    if (image) {
      const natural = { width: image.width, height: image.height };
      const base64 = image.data.toString("base64");
      if (as === "data") {
        return {
          logoSrc: `data:${image.contentType};base64,${base64}`,
          logoNatural: natural,
          inlineImages: [],
        };
      }
      const cid = emailImageCid(image.id);
      return {
        logoSrc: `cid:${cid}`,
        logoNatural: natural,
        inlineImages: [{ cid, filename: image.filename, contentType: image.contentType, base64 }],
      };
    }
  }
  return { logoSrc: as === "data" ? emailLogoDataUrl() : EMAIL_LOGO_SRC, inlineImages: [] };
}
