// igs-pharma#298: the e-mail centre on real Postgres, with the RBAC catalogue loaded from the
// database and the real audit port: who may edit and send, the consent rule, the welcome mail once,
// cancelling, and the worker's delivery of each mail.
import { randomUUID } from "node:crypto";

import {
  type EmailTexts,
  SYSTEM_EMAIL_KEYS,
  SYSTEM_EMAIL_TEXTS,
  WELCOME_TEXTS,
  emptyEmailTexts,
} from "@igs/config";
import { type IsolatedDatabase, createIsolatedDatabase } from "@igs/db/testing";
import { type Actor, isDomainError, registerEvents } from "@igs/kernel";
import { type KernelTestHandles, configureKernelForTests } from "@igs/kernel/testing";
import { createAuditPort, registerAuditAction } from "@igs/module-audit";
import { identitySchema, loadRbacCatalogue } from "@igs/module-identity";
import { privacySchema } from "@igs/module-privacy";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  CampaignQueued,
  type EmailToSend,
  archiveEmailImage,
  archiveTemplate,
  cancelCampaign,
  createCampaign,
  getCampaign,
  getEmailImage,
  getTemplate,
  listEmailImages,
  listTemplates,
  previewAudience,
  registerAuditActions,
  renderSystemEmail,
  runCampaign,
  runDispatch,
  saveTemplate,
  sendSystemMail,
  sendTestEmail,
  uploadEmailImage,
} from "../src";
import { deliveries, templates } from "../src/schema";

let iso: IsolatedDatabase;
let kernel: KernelTestHandles;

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
  kernel.clock.set(new Date());
  registerEvents(CampaignQueued);
  await iso.sql`DELETE FROM messaging.deliveries`;
  await iso.sql`DELETE FROM messaging.campaigns`;
  await iso.sql`DELETE FROM messaging.template_texts WHERE template_id IN (SELECT id FROM messaging.templates WHERE system_key IS NULL)`;
  await iso.sql`DELETE FROM messaging.templates WHERE system_key IS NULL`;
  await iso.sql`UPDATE messaging.templates SET logo_mode = 'default', logo_image_id = NULL, logo_size = 48`;
  await iso.sql`DELETE FROM messaging.images`;
  // the automatic mails other than the welcome mail start with their starter words again
  await iso.sql`DELETE FROM messaging.template_texts WHERE template_id IN (SELECT id FROM messaging.templates WHERE system_key IS NOT NULL AND system_key <> 'welcome')`;
  await iso.sql`UPDATE messaging.templates SET enabled = true`;
  await iso.sql`UPDATE identity.users SET status = 'suspended' WHERE kind = 'customer'`;
});

const staffActor = (roles: string[], id: string = randomUUID()): Actor => ({
  type: "user",
  id,
  roles,
  kind: "staff",
  mfaVerified: true,
  passkeyCheckedAt: null,
});
const owner = () => staffActor(["owner"]);

const { users } = identitySchema;
async function person(opts: {
  kind?: "customer" | "staff";
  locale?: "nl" | "fr" | "de" | "en";
  status?: "active" | "suspended";
  consent?: boolean;
}) {
  const email = `${randomUUID().slice(0, 8)}@example.be`;
  const [user] = await iso.db
    .insert(users)
    .values({
      name: "Marie Peeters",
      email,
      kind: opts.kind ?? "customer",
      status: opts.status ?? "active",
      locale: opts.locale ?? "nl",
    })
    .returning();
  if (!user) throw new Error("insert failed");
  if (opts.consent !== undefined) {
    await iso.db.insert(privacySchema.consentEvents).values({
      subjectRef: email,
      purpose: "marketing_email",
      granted: opts.consent,
      policyVersion: "1",
      source: "storefront",
      actorType: "user",
      actorId: user.id,
    });
  }
  return user;
}

const words = (subject: string): EmailTexts => {
  const t = emptyEmailTexts();
  t.nl = { ...t.nl, subject, body: "Dag {{name}},\n\nNieuws.", heading: "Nieuws" };
  return t;
};

async function newTemplate(category: "service" | "promotional" = "service", enabled = true) {
  const { id } = await saveTemplate(
    {
      id: null,
      category,
      name: `T ${category}`,
      enabled,
      texts: words("Onderwerp"),
      expectedRev: 0,
    },
    owner(),
  );
  return id;
}

const codeOf = async (promise: Promise<unknown>): Promise<string> => {
  try {
    await promise;
  } catch (error) {
    if (isDomainError(error)) return error.code;
    throw error;
  }
  return "no error";
};

function recorder(fail: (mail: EmailToSend) => boolean = () => false) {
  const sent: EmailToSend[] = [];
  return {
    sent,
    send: async (mail: EmailToSend) => {
      if (fail(mail)) throw new Error("smtp down");
      sent.push(mail);
    },
  };
}

describe("templates", () => {
  it("the welcome mail is seeded by the migration with the starter copy", async () => {
    const list = await listTemplates({}, owner());
    const welcome = list.find((t) => t.systemKey === "welcome");
    expect(welcome).toMatchObject({ category: "system", enabled: true });
    const view = await getTemplate({ id: welcome?.id ?? "" }, owner());
    expect(view.texts).toEqual(WELCOME_TEXTS);
  });

  it("owner and titular pharmacist write; other staff are refused", async () => {
    const input = {
      id: null,
      category: "service" as const,
      name: "Opening hours",
      enabled: true,
      texts: words("Nieuwe openingsuren"),
      expectedRev: 0,
    };
    expect(await codeOf(saveTemplate(input, staffActor(["pharmacist_titular"])))).toBe("no error");
    expect(await codeOf(saveTemplate(input, staffActor(["pharmacy_assistant"])))).toBe(
      "kernel.forbidden",
    );
  });

  it("validates again, refuses a stale save and keeps system templates system", async () => {
    const id = await newTemplate();
    expect(
      await codeOf(
        saveTemplate(
          { id, category: "service", name: "", enabled: true, texts: words("x"), expectedRev: 1 },
          owner(),
        ),
      ),
    ).toBe("messaging.template_invalid");
    expect(
      await codeOf(
        saveTemplate(
          { id, category: "service", name: "n", enabled: true, texts: words("x"), expectedRev: 7 },
          owner(),
        ),
      ),
    ).toBe("messaging.template_stale");
    expect(
      await codeOf(
        saveTemplate(
          {
            id: null,
            category: "system",
            name: "n",
            enabled: true,
            texts: words("x"),
            expectedRev: 0,
          },
          owner(),
        ),
      ),
    ).toBe("messaging.template_invalid");
  });

  it("archives a template, never a system one", async () => {
    const id = await newTemplate();
    await archiveTemplate({ id }, owner());
    expect((await listTemplates({}, owner())).some((t) => t.id === id)).toBe(false);
    const [welcome] = await iso.db
      .select({ id: templates.id })
      .from(templates)
      .where(eq(templates.systemKey, "welcome"));
    expect(await codeOf(archiveTemplate({ id: welcome?.id ?? "" }, owner()))).toBe(
      "messaging.template_system",
    );
  });
});

describe("campaigns", () => {
  it("a promotion reaches only active customers whose latest consent is granted", async () => {
    const yes = await person({ consent: true });
    const no = await person({ consent: false });
    await person({}); // never answered
    await person({ consent: true, status: "suspended" });
    await person({ kind: "staff", consent: true });
    const templateId = await newTemplate("promotional");
    const preview = await previewAudience({ templateId, audience: "all_customers" }, owner());
    expect(preview).toEqual({ recipients: 1, unknownAddresses: 0, withoutConsent: 2 });

    const { campaignId, recipients } = await createCampaign(
      { templateId, audience: "all_customers", shopUrl: "https://igs-pharma.be/x" },
      owner(),
    );
    expect(recipients).toBe(1);
    // consent withdrawn after the send was made: skipped at send time
    await iso.db.insert(privacySchema.consentEvents).values({
      subjectRef: yes.email.toLowerCase(),
      purpose: "marketing_email",
      granted: false,
      policyVersion: "1",
      source: "storefront",
      actorType: "user",
      actorId: yes.id,
    });
    const { sent, send } = recorder();
    await runCampaign(campaignId, send, {});
    expect(sent).toEqual([]);
    const view = await getCampaign({ id: campaignId }, owner());
    expect(view).toMatchObject({ status: "sent", skipReasons: { no_consent: 1 } });
    expect(no.id).toBeTruthy();
  });

  it("a service notice goes to chosen addresses, unknown ones counted, in each language", async () => {
    const fr = await person({ locale: "fr" });
    const nl = await person({ locale: "nl" });
    const templateId = await newTemplate("service");
    const { campaignId, recipients, unknownAddresses } = await createCampaign(
      {
        templateId,
        audience: "addresses",
        addresses: [fr.email.toUpperCase(), ` ${nl.email} `, "nobody@example.be"],
        shopUrl: "https://igs-pharma.be",
      },
      owner(),
    );
    expect({ recipients, unknownAddresses }).toEqual({ recipients: 2, unknownAddresses: 1 });
    const { sent, send } = recorder();
    await runCampaign(campaignId, send, {});
    expect(sent.map((m) => m.to).sort()).toEqual([fr.email, nl.email].sort());
    expect(sent.find((m) => m.to === fr.email)?.html).toContain('lang="fr"');
    expect(sent[0]?.subject).toBe("Onderwerp");
    expect((await getCampaign({ id: campaignId }, owner())).counts).toEqual({
      pending: 0,
      sent: 2,
      skipped: 0,
      failed: 0,
    });
    // a second run sends nothing more
    await runCampaign(campaignId, send, {});
    expect(sent).toHaveLength(2);
  });

  it("refuses bad addresses, an empty audience and a switched-off template", async () => {
    const templateId = await newTemplate("service");
    expect(
      await codeOf(
        createCampaign(
          { templateId, audience: "addresses", addresses: ["not-an-address"] },
          owner(),
        ),
      ),
    ).toBe("messaging.addresses_invalid");
    expect(
      await codeOf(
        createCampaign(
          { templateId, audience: "addresses", addresses: ["nobody@example.be"] },
          owner(),
        ),
      ),
    ).toBe("messaging.no_recipients");
    const off = await newTemplate("service", false);
    await person({});
    expect(
      await codeOf(createCampaign({ templateId: off, audience: "all_customers" }, owner())),
    ).toBe("messaging.template_not_sendable");
  });

  it("only the owner sends; a scheduled send waits for the dispatch and can be cancelled", async () => {
    await person({});
    const templateId = await newTemplate("service");
    expect(
      await codeOf(
        createCampaign(
          { templateId, audience: "all_customers" },
          staffActor(["pharmacist_titular"]),
        ),
      ),
    ).toBe("kernel.forbidden");
    const later = new Date(Date.now() + 60 * 60 * 1000);
    const { campaignId } = await createCampaign(
      { templateId, audience: "all_customers", scheduledAt: later },
      owner(),
    );
    const { sent, send } = recorder();
    await runDispatch(send, {});
    expect(sent).toEqual([]);
    expect((await getCampaign({ id: campaignId }, owner())).status).toBe("scheduled");
    expect(await cancelCampaign({ id: campaignId }, owner())).toEqual({ stopped: 1 });
    expect(await codeOf(cancelCampaign({ id: campaignId }, owner()))).toBe(
      "messaging.campaign_finished",
    );
    const view = await getCampaign({ id: campaignId }, owner());
    expect(view).toMatchObject({ status: "cancelled", skipReasons: { cancelled: 1 } });
  });

  it("a failing send is retried by the dispatch and marked failed after three attempts", async () => {
    const c = await person({});
    const templateId = await newTemplate("service");
    const { campaignId } = await createCampaign({ templateId, audience: "all_customers" }, owner());
    const { send } = recorder(() => true);
    await runCampaign(campaignId, send, {});
    for (let i = 0; i < 2; i += 1) {
      // the lease runs out: the next pass claims it again
      await iso.sql`UPDATE messaging.deliveries SET claimed_at = now() - interval '1 hour'`;
      await runDispatch(send, {});
    }
    const [row] = await iso.db.select().from(deliveries).where(eq(deliveries.userId, c.id));
    expect(row).toMatchObject({ status: "failed", attempts: 3 });
    expect((await getCampaign({ id: campaignId }, owner())).status).toBe("sent");
  });

  it("a test goes to the staff member who asks, any template, consent aside", async () => {
    const me = await person({ kind: "staff" });
    const templateId = await newTemplate("promotional", false);
    const { campaignId } = await sendTestEmail(
      { templateId, shopUrl: null },
      staffActor(["owner"], me.id),
    );
    const { sent, send } = recorder();
    await runCampaign(campaignId, send, {});
    expect(sent.map((m) => m.to)).toEqual([me.email]);
  });
});

describe("the welcome mail", () => {
  it("is sent once per customer, in their language, with the shop's links", async () => {
    const c = await person({ locale: "de" });
    const { sent, send } = recorder();
    expect(await sendSystemMail("welcome", c.id, send, { shopUrl: "https://igs-pharma.be" })).toBe(
      "queued",
    );
    expect(await sendSystemMail("welcome", c.id, send, {})).toBe("duplicate");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      to: c.email,
      subject: "Willkommen bei IGS-Pharma, Marie Peeters",
    });
    expect(sent[0]?.html).toContain('href="https://igs-pharma.be/de"');
  });

  it("is not sent while switched off", async () => {
    await iso.sql`UPDATE messaging.templates SET enabled = false WHERE system_key = 'welcome'`;
    const c = await person({});
    const { sent, send } = recorder();
    expect(await sendSystemMail("welcome", c.id, send, {})).toBe("off");
    expect(sent).toEqual([]);
  });
});

describe("the automatic account and order mails", () => {
  const idOf = async (key: string) => {
    const [row] = await iso.db
      .select({ id: templates.id })
      .from(templates)
      .where(eq(templates.systemKey, key));
    if (!row) throw new Error(`no template ${key}`);
    return row.id;
  };
  const order = { reference: "IGS-2026-000123" };

  it("every one is listed, with its starter subject until the owner saves words", async () => {
    const list = await listTemplates({}, owner());
    const system = list.filter((t) => t.category === "system");
    expect(system.map((t) => t.systemKey).sort()).toEqual([...SYSTEM_EMAIL_KEYS].sort());
    expect(system.find((t) => t.systemKey === "order_shipped")?.subject).toBe(
      SYSTEM_EMAIL_TEXTS.order_shipped.nl.subject,
    );
    const view = await getTemplate({ id: await idOf("order_shipped") }, owner());
    expect(view.texts).toEqual(SYSTEM_EMAIL_TEXTS.order_shipped);
  });

  it("are sent with the starter words, then with the words the owner saved", async () => {
    const before = await renderSystemEmail("order_ready_for_pickup", {
      locale: "fr",
      name: "Marie",
      variables: order,
    });
    expect(before?.subject).toBe("Votre commande IGS-2026-000123 est prête");
    expect(before?.html).toContain('src="cid:');

    const id = await idOf("order_ready_for_pickup");
    const view = await getTemplate({ id }, owner());
    const texts: EmailTexts = {
      ...view.texts,
      fr: { ...view.texts.fr, subject: "C'est prêt : {{reference}}" },
    };
    await saveTemplate(
      { id, category: "system", name: view.name, enabled: true, texts, expectedRev: view.rev },
      owner(),
    );
    const after = await renderSystemEmail("order_ready_for_pickup", {
      locale: "fr",
      name: "Marie",
      variables: order,
    });
    expect(after?.subject).toBe("C'est prêt : IGS-2026-000123");
  });

  it("refuse words without the code, and a security or order mail can't be switched off", async () => {
    const id = await idOf("sign_in_code");
    const view = await getTemplate({ id }, owner());
    const save = (patch: { texts?: EmailTexts; enabled?: boolean }) =>
      saveTemplate(
        {
          id,
          category: "system",
          name: view.name,
          enabled: patch.enabled ?? true,
          texts: patch.texts ?? view.texts,
          expectedRev: view.rev,
        },
        owner(),
      );
    const noCode: EmailTexts = { ...view.texts, nl: { ...view.texts.nl, body: "Uw code." } };
    const refused = await save({ texts: noCode }).catch((e: unknown) => e);
    expect(isDomainError(refused) && refused.code).toBe("messaging.template_invalid");
    expect(isDomainError(refused) && refused.fields).toContainEqual({
      path: "body.nl",
      code: "placeholder_missing",
    });
    const off = await save({ enabled: false }).catch((e: unknown) => e);
    expect(isDomainError(off) && off.fields).toContainEqual({ path: "enabled", code: "required" });
  });

  it("a code mail never goes out without a well-formed code", async () => {
    await expect(
      renderSystemEmail("sign_in_code", { locale: "nl", name: "", variables: {} }),
    ).rejects.toThrow(/messaging\.value_missing/);
    await expect(
      renderSystemEmail("sign_in_code", { locale: "nl", name: "", variables: { code: "12ab56" } }),
    ).rejects.toThrow(/messaging\.value_missing/);
    const ok = await renderSystemEmail("sign_in_code", {
      locale: "nl",
      name: "",
      variables: { code: "042917" },
    });
    expect(ok?.text).toContain("042917");
  });

  it("the payment-failed mail is not sent while switched off", async () => {
    await iso.sql`UPDATE messaging.templates SET enabled = false WHERE system_key = 'order_payment_failed'`;
    expect(
      await renderSystemEmail("order_payment_failed", {
        locale: "nl",
        name: "Marie",
        variables: order,
      }),
    ).toBeNull();
  });

  it("a test of an automatic mail shows made-up values", async () => {
    const me = await person({ kind: "staff" });
    const { campaignId } = await sendTestEmail(
      { templateId: await idOf("order_refund_completed"), shopUrl: "https://igs-pharma.be" },
      staffActor(["owner"], me.id),
    );
    const { sent, send } = recorder();
    await runCampaign(campaignId, send, {});
    expect(sent[0]?.subject).toBe("Terugbetaling voor bestelling IGS-2026-000123 uitgevoerd");
    expect(sent[0]?.text).toContain("€ 12,50");
  });
});

/** A real PNG of `w` × `h` (signature and IHDR are all the checks read). */
function png(w: number, h: number, salt = 0): Uint8Array {
  const bytes = new Uint8Array(64);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13], 0);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  new DataView(bytes.buffer).setUint32(16, w);
  new DataView(bytes.buffer).setUint32(20, h);
  bytes[40] = salt;
  return bytes;
}

describe("the look: tone icon and logo", () => {
  it("the automatic mails start with the icon that fits them", async () => {
    const list = await listTemplates({}, owner());
    const failed = list.find((t) => t.systemKey === "order_payment_failed");
    const view = await getTemplate({ id: failed?.id ?? "" }, owner());
    expect(view.look).toEqual({
      tone: "failure",
      logoMode: "default",
      logoImageId: null,
      logoSize: 48,
    });
    const mail = await renderSystemEmail("order_payment_failed", {
      locale: "en",
      name: "Marie",
      variables: { reference: "IGS-2026-000010" },
    });
    expect(mail?.html).toContain('aria-label="Failed"');
    expect(mail?.inlineImages).toBeUndefined();
  });

  it("an uploaded logo is checked, listed, sent inside the mail and can't be removed while used", async () => {
    // not an image, too small, too big
    expect(
      await codeOf(
        uploadEmailImage({ data: new TextEncoder().encode("<svg/>"), filename: "x.svg" }, owner()),
      ),
    ).toBe("messaging.image_invalid");
    expect(await codeOf(uploadEmailImage({ data: png(8, 8), filename: "a.png" }, owner()))).toBe(
      "messaging.image_invalid",
    );
    expect(
      await codeOf(
        uploadEmailImage({ data: new Uint8Array(600 * 1024), filename: "a.png" }, owner()),
      ),
    ).toBe("messaging.image_invalid");
    // only the owner and the titular pharmacist upload
    expect(
      await codeOf(
        uploadEmailImage({ data: png(200, 100), filename: "a.png" }, staffActor(["assistant"])),
      ),
    ).toBe("kernel.forbidden");

    const image = await uploadEmailImage(
      { data: png(200, 100), filename: "C:\\logos\\Kerst & <logo>.PNG" },
      owner(),
    );
    expect(image).toMatchObject({ contentType: "image/png", width: 200, height: 100 });
    expect(image.filename).toBe("Kerst logo.png");
    // the same bytes again: the same image
    const again = await uploadEmailImage({ data: png(200, 100), filename: "b.png" }, owner());
    expect(again.id).toBe(image.id);
    expect((await getEmailImage({ id: image.id }, owner())).data.byteLength).toBe(64);

    // a template that shows it, as big as the slider says
    const { id } = await saveTemplate(
      {
        id: null,
        category: "service",
        name: "Kerst",
        enabled: true,
        texts: words("Fijne feesten"),
        look: { tone: "tip", logoMode: "custom", logoImageId: image.id, logoSize: 40 },
        expectedRev: 0,
      },
      owner(),
    );
    expect((await getTemplate({ id }, owner())).look).toEqual({
      tone: "tip",
      logoMode: "custom",
      logoImageId: image.id,
      logoSize: 40,
    });
    expect((await listEmailImages({}, owner()))[0]).toMatchObject({ id: image.id, usedBy: 1 });
    expect(await codeOf(archiveEmailImage({ id: image.id }, owner()))).toBe(
      "messaging.image_in_use",
    );

    const me = await person({ kind: "staff" });
    const { campaignId } = await sendTestEmail(
      { templateId: id, shopUrl: null },
      staffActor(["owner"], me.id),
    );
    const { sent, send } = recorder();
    await runCampaign(campaignId, send, {});
    const mail = sent[0];
    expect(mail?.inlineImages?.[0]).toMatchObject({
      cid: `logo-${image.id}@igs-pharma.be`,
      contentType: "image/png",
      filename: "Kerst logo.png",
    });
    expect(mail?.html).toContain(`src="cid:logo-${image.id}@igs-pharma.be" width="80" height="40"`);
    expect(mail?.html).toContain('aria-label="Tip"');

    // a custom logo needs an image from the list
    const view = await getTemplate({ id }, owner());
    expect(
      await codeOf(
        saveTemplate(
          {
            id,
            category: "service",
            name: view.name,
            enabled: true,
            texts: view.texts,
            look: { ...view.look, logoImageId: randomUUID() },
            expectedRev: view.rev,
          },
          owner(),
        ),
      ),
    ).toBe("messaging.template_invalid");

    // no logo: nothing sent inside, and the image may go
    await saveTemplate(
      {
        id,
        category: "service",
        name: view.name,
        enabled: true,
        texts: view.texts,
        look: { tone: "none", logoMode: "none", logoImageId: image.id, logoSize: 48 },
        expectedRev: view.rev,
      },
      owner(),
    );
    expect((await getTemplate({ id }, owner())).look.logoImageId).toBeNull();
    await archiveEmailImage({ id: image.id }, owner());
    expect(await listEmailImages({}, owner())).toEqual([]);
    const [audit] =
      await iso.sql`SELECT data FROM audit.events WHERE action = 'messaging.template.save' ORDER BY seq DESC LIMIT 1`;
    expect(audit?.data).toMatchObject({ changed: "tone,logo" });
  });

  it("a save without a look keeps the stored one", async () => {
    const { id } = await saveTemplate(
      {
        id: null,
        category: "service",
        name: "Look",
        enabled: true,
        texts: words("Onderwerp"),
        look: { tone: "warning", logoMode: "default", logoImageId: null, logoSize: 64 },
        expectedRev: 0,
      },
      owner(),
    );
    const view = await getTemplate({ id }, owner());
    await saveTemplate(
      {
        id,
        category: "service",
        name: "Look 2",
        enabled: true,
        texts: view.texts,
        expectedRev: view.rev,
      },
      owner(),
    );
    expect((await getTemplate({ id }, owner())).look).toMatchObject({
      tone: "warning",
      logoSize: 64,
    });
  });
});
