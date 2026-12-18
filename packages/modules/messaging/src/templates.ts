import {
  EMAIL_CATEGORIES,
  EMAIL_LOCALES,
  EMAIL_LOGO_MODES,
  EMAIL_LOGO_SIZE,
  EMAIL_TONES,
  type EmailCategory,
  type EmailLocaleText,
  type EmailTexts,
  SYSTEM_EMAILS,
  SYSTEM_EMAIL_TEXTS,
  emptyEmailText,
  isSystemEmailKey,
  validateEmailTemplate,
} from "@igs/config";
import { type Tx, command, conflict, notFound, query, validationFailed } from "@igs/kernel";
import { PERMISSIONS } from "@igs/rbac";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";

import { MESSAGING_AUDIT } from "./audit";
import { type TemplateLook, lookOf } from "./images";
import { campaigns, images, templateTexts, templates } from "./schema";

type Reader = Pick<Tx, "select">;

/** A template in the list. */
export interface TemplateSummary {
  readonly id: string;
  readonly systemKey: string | null;
  readonly category: EmailCategory;
  readonly name: string;
  readonly enabled: boolean;
  readonly archived: boolean;
  /** The Dutch subject, for the list. */
  readonly subject: string;
  readonly updatedAt: Date;
}

/** A template as the editor opens it. */
export interface TemplateView extends Omit<TemplateSummary, "subject"> {
  readonly texts: EmailTexts;
  /** The tone badge and the logo. */
  readonly look: TemplateLook;
  readonly rev: number;
}

/** The texts of a template, every language present (an absent row is empty). */
export async function loadTemplateTexts(db: Reader, templateId: string): Promise<EmailTexts> {
  const rows = await db
    .select()
    .from(templateTexts)
    .where(eq(templateTexts.templateId, templateId));
  const texts = Object.fromEntries(EMAIL_LOCALES.map((l) => [l, emptyEmailText()])) as Record<
    string,
    EmailLocaleText
  >;
  for (const r of rows) {
    texts[r.locale] = {
      subject: r.subject,
      preheader: r.preheader,
      heading: r.heading,
      body: r.body,
      buttonText: r.buttonText,
      buttonUrl: r.buttonUrl,
    };
  }
  return texts as EmailTexts;
}

/**
 * The texts an automatic mail is sent with: what the owner saved, or, while nothing was saved yet,
 * its starter words (`SYSTEM_EMAIL_TEXTS`). Any other template: what is stored.
 */
export async function loadTexts(
  db: Reader,
  template: { readonly id: string; readonly systemKey: string | null },
): Promise<EmailTexts> {
  const stored = await loadTemplateTexts(db, template.id);
  if (!template.systemKey || !isSystemEmailKey(template.systemKey)) return stored;
  const saved = EMAIL_LOCALES.some(
    (l) => stored[l].subject.trim() !== "" || stored[l].body.trim() !== "",
  );
  return saved ? stored : SYSTEM_EMAIL_TEXTS[template.systemKey];
}

/** Every template, system ones first, then by category and name; archived ones only when asked. */
export const listTemplates = query({
  name: "messaging.template.list",
  input: z.object({ includeArchived: z.boolean().default(false) }),
  permission: PERMISSIONS.messaging.read,
  async handler({ input, ctx }): Promise<TemplateSummary[]> {
    const rows = await ctx.tx
      .select({
        id: templates.id,
        systemKey: templates.systemKey,
        category: templates.category,
        name: templates.name,
        enabled: templates.enabled,
        archived: templates.archived,
        updatedAt: templates.updatedAt,
        subject: sql<string>`coalesce(${templateTexts.subject}, '')`,
      })
      .from(templates)
      .leftJoin(
        templateTexts,
        and(eq(templateTexts.templateId, templates.id), eq(templateTexts.locale, "nl")),
      )
      .where(input.includeArchived ? undefined : eq(templates.archived, false))
      .orderBy(
        sql`${templates.systemKey} IS NULL`,
        asc(templates.category),
        asc(templates.name),
        desc(templates.updatedAt),
      );
    return rows.map((r) => ({
      ...r,
      category: r.category as EmailCategory,
      // an automatic mail not edited yet shows its starter subject
      subject:
        r.subject === "" && r.systemKey && isSystemEmailKey(r.systemKey)
          ? SYSTEM_EMAIL_TEXTS[r.systemKey].nl.subject
          : r.subject,
    }));
  },
});

/** One template with its four languages (`messaging.template_not_found`). */
export const getTemplate = query({
  name: "messaging.template.get",
  input: z.object({ id: z.uuid() }),
  permission: PERMISSIONS.messaging.read,
  async handler({ input, ctx }): Promise<TemplateView> {
    const [row] = await ctx.tx.select().from(templates).where(eq(templates.id, input.id));
    if (!row) throw notFound("messaging.template_not_found");
    return {
      id: row.id,
      systemKey: row.systemKey,
      category: row.category as EmailCategory,
      name: row.name,
      enabled: row.enabled,
      archived: row.archived,
      updatedAt: row.updatedAt,
      rev: row.rev,
      texts: await loadTexts(ctx.tx, row),
      look: lookOf(row),
    };
  },
});

const lookInput = z.object({
  tone: z.enum(EMAIL_TONES),
  logoMode: z.enum(EMAIL_LOGO_MODES),
  logoImageId: z.uuid().nullable(),
  logoSize: z.number().int().min(EMAIL_LOGO_SIZE.min).max(EMAIL_LOGO_SIZE.max),
});

const localeText = z.object({
  subject: z.string().max(1000),
  preheader: z.string().max(1000),
  heading: z.string().max(1000),
  body: z.string().max(20000),
  buttonText: z.string().max(1000),
  buttonUrl: z.string().max(1000),
});

/**
 * Creates (no `id`) or saves a template. A system template keeps its category; no other template
 * can become one. Every field is checked again here, whatever the form did
 * (`messaging.template_invalid`, one issue per field); a save on an older version than the stored one
 * is refused (`messaging.template_stale`, 409). Audited with field names only, never the texts.
 */
export const saveTemplate = command({
  name: "messaging.template.save",
  input: z.object({
    id: z.uuid().nullable(),
    category: z.enum(EMAIL_CATEGORIES),
    name: z.string().max(1000),
    enabled: z.boolean(),
    texts: z.object({ nl: localeText, fr: localeText, de: localeText, en: localeText }),
    /** Left out: a new template gets the default look, a saved one keeps its own. */
    look: lookInput.optional(),
    expectedRev: z.number().int().min(0),
  }),
  output: z.object({ id: z.uuid(), rev: z.number().int() }),
  permission: PERMISSIONS.messaging.templatesManage,
  async handler({ input, ctx }) {
    const texts = Object.fromEntries(
      EMAIL_LOCALES.map((l) => {
        const t = input.texts[l];
        return [
          l,
          {
            subject: t.subject.trim(),
            preheader: t.preheader.trim(),
            heading: t.heading.trim(),
            body: t.body.replace(/\r\n?/g, "\n").trim(),
            buttonText: t.buttonText.trim(),
            buttonUrl: t.buttonUrl.trim(),
          },
        ];
      }),
    ) as EmailTexts;
    const name = input.name.trim();
    // an automatic mail is checked against its own values (its code, link or order reference)
    let stored: string | null = null;
    if (input.id) {
      const [found] = await ctx.tx
        .select({ systemKey: templates.systemKey })
        .from(templates)
        .where(eq(templates.id, input.id));
      stored = found?.systemKey ?? null;
    }
    const systemKey = stored && isSystemEmailKey(stored) ? stored : null;
    const spec = systemKey ? SYSTEM_EMAILS[systemKey] : null;
    const issues = validateEmailTemplate({ name, texts, systemKey });
    // security mails and the mails about a paid order always go out
    if (spec && !spec.canSwitchOff && !input.enabled) {
      issues.push({ path: "enabled", code: "required" });
    }
    // an uploaded logo must be one in the list (or the one the template already shows)
    const look = input.look
      ? {
          tone: input.look.tone,
          logoMode: input.look.logoMode,
          logoSize: input.look.logoSize,
          logoImageId: input.look.logoMode === "custom" ? input.look.logoImageId : null,
        }
      : null;
    if (look?.logoMode === "custom") {
      const [image] = look.logoImageId
        ? await ctx.tx
            .select({ archived: images.archived })
            .from(images)
            .where(eq(images.id, look.logoImageId))
        : [];
      let current: string | null = null;
      if (input.id) {
        const [found] = await ctx.tx
          .select({ logoImageId: templates.logoImageId })
          .from(templates)
          .where(eq(templates.id, input.id));
        current = found?.logoImageId ?? null;
      }
      if (!image || (image.archived && current !== look.logoImageId)) {
        issues.push({ path: "logoImageId", code: "required" });
      }
    }
    if (issues.length > 0) throw validationFailed("messaging.template_invalid", issues);

    let id = input.id;
    let before: {
      enabled: boolean;
      name: string;
      texts: EmailTexts;
      look: TemplateLook;
    } | null = null;
    let rev: number;
    if (id) {
      const [row] = await ctx.tx.select().from(templates).where(eq(templates.id, id)).for("update");
      if (!row) throw notFound("messaging.template_not_found");
      if (row.archived) throw conflict("messaging.template_archived");
      if (row.rev !== input.expectedRev) {
        throw conflict("messaging.template_stale", { currentVersion: row.rev });
      }
      // a system template stays one; nothing else becomes one
      if ((row.category === "system") !== (input.category === "system")) {
        throw validationFailed("messaging.template_invalid", [
          { path: "category", code: "not_allowed" },
        ]);
      }
      before = {
        enabled: row.enabled,
        name: row.name,
        texts: await loadTexts(ctx.tx, row),
        look: lookOf(row),
      };
      const [saved] = await ctx.tx
        .update(templates)
        .set({
          category: input.category,
          name,
          enabled: input.enabled,
          ...(look ?? {}),
          rev: sql`${templates.rev} + 1`,
          updatedByType: ctx.actor.type,
          updatedById: ctx.actor.id,
          updatedAt: ctx.now,
        })
        .where(eq(templates.id, id))
        .returning({ rev: templates.rev });
      if (!saved) throw new Error("messaging.template.save: the update returned no row");
      rev = saved.rev;
    } else {
      if (input.category === "system") {
        throw validationFailed("messaging.template_invalid", [
          { path: "category", code: "not_allowed" },
        ]);
      }
      if (input.expectedRev !== 0)
        throw conflict("messaging.template_stale", { currentVersion: 0 });
      const [created] = await ctx.tx
        .insert(templates)
        .values({
          category: input.category,
          name,
          enabled: input.enabled,
          ...(look ?? {}),
          updatedByType: ctx.actor.type,
          updatedById: ctx.actor.id,
          createdAt: ctx.now,
          updatedAt: ctx.now,
        })
        .returning({ id: templates.id, rev: templates.rev });
      if (!created) throw new Error("messaging.template.save: the insert returned no row");
      id = created.id;
      rev = created.rev;
    }
    for (const locale of EMAIL_LOCALES) {
      const row = texts[locale];
      await ctx.tx
        .insert(templateTexts)
        .values({ templateId: id, locale, ...row })
        .onConflictDoUpdate({ target: [templateTexts.templateId, templateTexts.locale], set: row });
    }

    const changed: string[] = [];
    if (before) {
      if (before.name !== name) changed.push("name");
      if (before.enabled !== input.enabled) changed.push("enabled");
      if (look) {
        if (before.look.tone !== look.tone) changed.push("tone");
        if (
          before.look.logoMode !== look.logoMode ||
          before.look.logoImageId !== look.logoImageId ||
          before.look.logoSize !== look.logoSize
        ) {
          changed.push("logo");
        }
      }
      for (const locale of EMAIL_LOCALES) {
        if (JSON.stringify(before.texts[locale]) !== JSON.stringify(texts[locale])) {
          changed.push(`texts.${locale}`);
        }
      }
    }
    await ctx.audit.record({
      action: MESSAGING_AUDIT.templateSave,
      entityType: "mail_template",
      entityId: id,
      data: {
        category: input.category,
        enabled: input.enabled,
        created: before === null,
        changed: changed.join(","),
        rev,
      },
    });
    return { id, rev };
  },
});

/**
 * Archives a template: it leaves the list and can no longer be sent. A system template is switched
 * off instead (`messaging.template_system`); one that a scheduled or running send still uses is
 * refused (`messaging.template_in_use`). Past sends keep pointing at it.
 */
export const archiveTemplate = command({
  name: "messaging.template.archive",
  input: z.object({ id: z.uuid() }),
  permission: PERMISSIONS.messaging.templatesManage,
  async handler({ input, ctx }) {
    const [row] = await ctx.tx
      .select({ category: templates.category, archived: templates.archived })
      .from(templates)
      .where(eq(templates.id, input.id))
      .for("update");
    if (!row) throw notFound("messaging.template_not_found");
    if (row.category === "system") throw conflict("messaging.template_system");
    if (row.archived) return { archived: true };
    const [busy] = await ctx.tx
      .select({ id: campaigns.id })
      .from(campaigns)
      .where(
        and(
          eq(campaigns.templateId, input.id),
          inArray(campaigns.status, ["scheduled", "sending"]),
        ),
      )
      .limit(1);
    if (busy) throw conflict("messaging.template_in_use");
    await ctx.tx
      .update(templates)
      .set({
        archived: true,
        rev: sql`${templates.rev} + 1`,
        updatedByType: ctx.actor.type,
        updatedById: ctx.actor.id,
        updatedAt: ctx.now,
      })
      .where(eq(templates.id, input.id));
    await ctx.audit.record({
      action: MESSAGING_AUDIT.templateArchive,
      entityType: "mail_template",
      entityId: input.id,
      data: { category: row.category },
    });
    return { archived: true };
  },
});
