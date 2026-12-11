// The promo commands on real Postgres, with the RBAC catalogue loaded from the database and the real
// audit port: who may manage it, validation, versions, bump, the public read and the video store.
import { randomUUID } from "node:crypto";

import { type IsolatedDatabase, createIsolatedDatabase } from "@igs/db/testing";
import { type Actor, isDomainError } from "@igs/kernel";
import { type KernelTestHandles, configureKernelForTests } from "@igs/kernel/testing";
import { createAuditPort, registerAuditAction } from "@igs/module-audit";
import { loadRbacCatalogue } from "@igs/module-identity";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { STARTER_TEXTS } from "@igs/config";
import {
  bumpPromoVersion,
  getPromoAdmin,
  getPublicPromo,
  getPublicPromoMediaMeta,
  readPromoMedia,
  readPublicPromoMedia,
  registerAuditActions,
  setPromo,
  uploadPromoMedia,
} from "../src";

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
  await iso.sql`DELETE FROM promo.texts`;
  await iso.sql`DELETE FROM promo.promos`;
  await iso.sql`DELETE FROM promo.media`;
});

const staff = (roles: string[]): Actor => ({
  type: "user",
  id: randomUUID(),
  roles,
  kind: "staff",
  mfaVerified: true,
  passkeyCheckedAt: null,
});
const owner = () => staff(["owner"]);
const visitor: Actor = { type: "system", id: "storefront", roles: ["system_storefront"] };

const codeOf = async (promise: Promise<unknown>): Promise<string> => {
  try {
    await promise;
  } catch (error) {
    if (isDomainError(error)) return error.code;
    throw error;
  }
  return "no error";
};

const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));
const box = (type: string, ...payload: number[][]): number[] => {
  const body = payload.flat();
  const size = body.length + 8;
  return [
    (size >>> 24) & 255,
    (size >>> 16) & 255,
    (size >>> 8) & 255,
    size & 255,
    ...ascii(type),
    ...body,
  ];
};
/** A small but structurally real MP4: ftyp, moov > trak > mdia > hdlr "vide", and `extra` bytes of mdat. */
const mp4 = (extra = 64) =>
  Uint8Array.from([
    ...box("ftyp", ascii("isom"), [0, 0, 0, 0]),
    ...box(
      "moov",
      box(
        "trak",
        box("mdia", box("hdlr", [0, 0, 0, 0, 0, 0, 0, 0], ascii("vide"), new Array(12).fill(0))),
      ),
    ),
    ...box("mdat", new Array(extra).fill(7)),
  ]);

const form = (mediaId: string | null, over: Record<string, unknown> = {}) => ({
  enabled: false,
  startsAt: null,
  endsAt: null,
  defaultMediaId: mediaId,
  linkUrl: "/products",
  texts: Object.fromEntries(
    Object.entries(STARTER_TEXTS).map(([l, t]) => [l, { ...t, mediaId: null }]),
  ) as never,
  expectedRev: 0,
  ...over,
});

describe("who may manage it", () => {
  it("the owner and the titular pharmacist; nobody else", async () => {
    for (const roles of [["owner"], ["pharmacist_titular"]]) {
      await expect(getPromoAdmin({}, staff(roles))).resolves.toMatchObject({ isDefault: true });
    }
    for (const roles of [
      ["pharmacist"],
      ["pharmacy_assistant"],
      ["customer_service"],
      ["content_editor"],
      ["customer"],
    ]) {
      expect(await codeOf(getPromoAdmin({}, staff(roles))), roles[0]).not.toBe("no error");
      expect(await codeOf(setPromo(form(null), staff(roles))), roles[0]).not.toBe("no error");
      expect(await codeOf(uploadPromoMedia({ data: mp4() }, staff(roles))), roles[0]).not.toBe(
        "no error",
      );
    }
  });
  it("starts off, with the starter copy", async () => {
    const view = await getPromoAdmin({}, owner());
    expect(view).toMatchObject({ enabled: false, rev: 0, contentVersion: 1, isDefault: true });
    expect(view.texts.nl.title).toBe(STARTER_TEXTS.nl.title);
    expect(await getPublicPromo({ locale: "nl" }, visitor)).toBeNull();
  });
});

describe("uploads", () => {
  it("keeps a sniffed MP4 and audits identifiers only", async () => {
    const me = owner();
    const out = await uploadPromoMedia({ data: mp4() }, me);
    expect(out).toMatchObject({ contentType: "video/mp4", byteSize: mp4().length });
    const rows = await iso.sql`SELECT data, content_type FROM promo.media`;
    expect(rows).toHaveLength(1);
    const audit =
      await iso.sql`SELECT data FROM audit.events WHERE action = 'promo.media.upload' ORDER BY seq DESC LIMIT 1`;
    expect(JSON.stringify(audit[0])).not.toContain("ftyp");
  });
  it("refuses a file that starts like a video but holds none: cut off after its header, or sound only", async () => {
    const whole = mp4();
    const cutAfterHeader = whole.subarray(0, 20); // just ftyp
    const moovCut = whole.subarray(0, 40); // moov begins but is not whole
    const audioOnly = Uint8Array.from(whole);
    const sound = new TextEncoder().encode("soun");
    const at = [...audioOnly].findIndex(
      (_, i) => String.fromCharCode(...audioOnly.subarray(i, i + 4)) === "vide",
    );
    audioOnly.set(sound, at);
    for (const data of [cutAfterHeader, moovCut, audioOnly]) {
      const err = await uploadPromoMedia({ data }, owner()).catch((e) => e);
      expect(isDomainError(err) && err.code).toBe("promo.media_invalid");
      expect(err.fields).toEqual([{ path: "file", code: "no_video" }]);
    }
    expect(await iso.sql`SELECT 1 FROM promo.media`).toHaveLength(0);
  });
  it("refuses what is not a video, however it is named, and empty or oversized files", async () => {
    const html = new TextEncoder().encode("<html><script>alert(1)</script></html>");
    await expect(codeOf(uploadPromoMedia({ data: html }, owner()))).resolves.toBe(
      "promo.media_invalid",
    );
    await expect(codeOf(uploadPromoMedia({ data: new Uint8Array(0) }, owner()))).resolves.toBe(
      "promo.media_invalid",
    );
    const big = new Uint8Array(50 * 1024 * 1024 + 1);
    big.set(mp4(0));
    await expect(codeOf(uploadPromoMedia({ data: big }, owner()))).resolves.toBe(
      "promo.media_invalid",
    );
    expect(await iso.sql`SELECT 1 FROM promo.media`).toHaveLength(0);
  });
});

describe("saving", () => {
  it("saves a draft, bumps the revision and refuses a stale form", async () => {
    const me = owner();
    const { id } = await uploadPromoMedia({ data: mp4() }, me);
    expect(await setPromo(form(id), me)).toEqual({ rev: 1 });
    expect(await setPromo(form(id, { expectedRev: 1, linkUrl: "/" }), me)).toEqual({ rev: 2 });
    await expect(codeOf(setPromo(form(id, { expectedRev: 1 }), me))).resolves.toBe(
      "promo.promo_stale",
    );
    const view = await getPromoAdmin({}, me);
    expect(view).toMatchObject({
      rev: 2,
      isDefault: false,
      enabled: false,
      linkUrl: "/",
      defaultMediaId: id,
    });
    expect(view.media).toHaveLength(1);
  });
  it("turning it on needs a Dutch text and a video; every field is checked again", async () => {
    const me = owner();
    const err = await setPromo(form(null, { enabled: true }), me).catch((e) => e);
    expect(isDomainError(err) && err.code).toBe("promo.promo_invalid");
    expect(err.fields).toEqual([{ path: "defaultMediaId", code: "video_needed" }]);
    const { id } = await uploadPromoMedia({ data: mp4() }, me);
    await expect(codeOf(setPromo(form(id, { linkUrl: "javascript:alert(1)" }), me))).resolves.toBe(
      "promo.promo_invalid",
    );
    await expect(codeOf(setPromo(form(randomUUID()), me))).resolves.toBe("promo.media_not_found");
  });
  it("audits what changed, never the texts", async () => {
    const me = owner();
    const { id } = await uploadPromoMedia({ data: mp4() }, me);
    await setPromo(form(id, { enabled: true }), me);
    const [row] =
      await iso.sql`SELECT data FROM audit.events WHERE action = 'promo.promo.set' ORDER BY seq DESC LIMIT 1`;
    const data = row?.data as Record<string, unknown>;
    expect(data).toMatchObject({ enabled: true, previousEnabled: false, rev: 1 });
    expect(String(data.changed)).toContain("enabled");
    expect(JSON.stringify(data)).not.toContain("webshop");
  });
  it("forgets uploads nothing points at once they are a day old", async () => {
    const me = owner();
    const old = await uploadPromoMedia({ data: mp4() }, me);
    await iso.sql`UPDATE promo.media SET created_at = now() - interval '2 days'`;
    const fresh = await uploadPromoMedia({ data: mp4(10) }, me);
    await setPromo(form(fresh.id), me);
    const left = await iso.sql`SELECT id FROM promo.media`;
    expect(left.map((r) => r.id)).toEqual([fresh.id]);
    expect(old.id).not.toBe(fresh.id);
  });
});

describe("what visitors get", () => {
  it("nothing while off, outside the window or before anything is saved", async () => {
    const me = owner();
    const { id } = await uploadPromoMedia({ data: mp4() }, me);
    await setPromo(form(id), me);
    expect(await getPublicPromo({ locale: "nl" }, visitor)).toBeNull();
    const later = new Date(now.getTime() + 3_600_000);
    await setPromo(form(id, { enabled: true, expectedRev: 1, startsAt: later }), me);
    expect(await getPublicPromo({ locale: "nl" }, visitor)).toBeNull();
    kernel.clock.set(new Date(later.getTime() + 1000));
    expect(await getPublicPromo({ locale: "nl" }, visitor)).not.toBeNull();
    await setPromo(
      form(id, {
        enabled: true,
        expectedRev: 2,
        startsAt: later,
        endsAt: new Date(later.getTime() + 60_000),
      }),
      me,
    );
    kernel.clock.set(new Date(later.getTime() + 120_000));
    expect(await getPublicPromo({ locale: "nl" }, visitor)).toBeNull();
  });
  it("each language its words, a language video over the shared one, Dutch as fallback", async () => {
    const me = owner();
    const shared = await uploadPromoMedia({ data: mp4(10) }, me);
    const own = await uploadPromoMedia({ data: mp4(20) }, me);
    const texts = {
      ...(form(null).texts as object),
      fr: { ...STARTER_TEXTS.fr, mediaId: own.id },
      de: { title: "", text: "", buttonText: "", mediaId: null },
    };
    await setPromo(form(shared.id, { enabled: true, texts }), me);
    const fr = await getPublicPromo({ locale: "fr" }, visitor);
    expect(fr).toMatchObject({
      title: STARTER_TEXTS.fr.title,
      version: 1,
      videoSrc: `/api/promo/media/${own.id}`,
    });
    const de = await getPublicPromo({ locale: "de" }, visitor);
    expect(de).toMatchObject({
      title: STARTER_TEXTS.nl.title,
      videoSrc: `/api/promo/media/${shared.id}`,
    });
    expect(de?.button).toEqual({ label: STARTER_TEXTS.nl.buttonText, href: "/products" });
  });
  it("'Show again to everyone' raises the version people remember", async () => {
    const me = owner();
    const { id } = await uploadPromoMedia({ data: mp4() }, me);
    await setPromo(form(id, { enabled: true }), me);
    expect((await getPublicPromo({ locale: "en" }, visitor))?.version).toBe(1);
    expect(await bumpPromoVersion({ expectedRev: 1 }, me)).toEqual({ contentVersion: 2, rev: 2 });
    expect((await getPublicPromo({ locale: "en" }, visitor))?.version).toBe(2);
    await expect(codeOf(bumpPromoVersion({ expectedRev: 1 }, me))).resolves.toBe(
      "promo.promo_stale",
    );
    await expect(
      codeOf(bumpPromoVersion({ expectedRev: 2 }, staff(["pharmacist"]))),
    ).resolves.not.toBe("no error");
  });
  it("a plain save does not bump the version", async () => {
    const me = owner();
    const { id } = await uploadPromoMedia({ data: mp4() }, me);
    await setPromo(form(id, { enabled: true }), me);
    await setPromo(form(id, { enabled: true, expectedRev: 1, linkUrl: "/" }), me);
    expect((await getPublicPromo({ locale: "nl" }, visitor))?.version).toBe(1);
  });
});

describe("the video bytes", () => {
  it("are public only for a live promo; the back-office reads any", async () => {
    const me = owner();
    const { id } = await uploadPromoMedia({ data: mp4() }, me);
    await setPromo(form(id), me);
    expect(await readPublicPromoMedia({ id }, visitor)).toBeNull();
    expect(await getPublicPromoMediaMeta({ id }, visitor)).toBeNull();
    expect((await readPromoMedia({ id }, me))?.byteSize).toBe(mp4().length);
    await setPromo(form(id, { enabled: true, expectedRev: 1 }), me);
    const whole = await readPublicPromoMedia({ id }, visitor);
    expect(whole).toMatchObject({
      contentType: "video/mp4",
      byteSize: mp4().length,
      start: 0,
      end: mp4().length - 1,
    });
    expect(whole?.bytes.length).toBe(mp4().length);
  });
  it("answers a range with exactly those bytes", async () => {
    const me = owner();
    const data = mp4();
    const { id } = await uploadPromoMedia({ data }, me);
    await setPromo(form(id, { enabled: true }), me);
    const part = await readPublicPromoMedia({ id, start: 8, end: 15 }, visitor);
    expect(part).toMatchObject({ start: 8, end: 15 });
    expect([...(part?.bytes ?? [])]).toEqual([...data.subarray(8, 16)]);
    expect(await readPublicPromoMedia({ id: randomUUID() }, visitor)).toBeNull();
  });
});
