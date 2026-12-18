import { describe, expect, it } from "vitest";

import { renderEmail } from "./email";
import { emptyEmailTexts } from "./email";
import {
  EMAIL_LOGO_MAX_WIDTH,
  EMAIL_TONES,
  EMAIL_TONE_LABELS,
  EMAIL_TONE_STYLES,
  clampEmailLogoSize,
  cleanEmailImageName,
  emailLogoBox,
  sniffEmailImage,
} from "./email-look";

const png = (w: number, h: number) => {
  const b = new Uint8Array(32);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, w);
  new DataView(b.buffer).setUint32(20, h);
  return b;
};

const jpeg = (w: number, h: number) =>
  new Uint8Array([
    0xff,
    0xd8,
    // APP0, 16 bytes
    0xff,
    0xe0,
    0x00,
    0x10,
    0x4a,
    0x46,
    0x49,
    0x46,
    0x00,
    0x01,
    0x01,
    0x00,
    0x00,
    0x01,
    0x00,
    0x01,
    0x00,
    0x00,
    // SOF0: length, precision, height, width
    0xff,
    0xc0,
    0x00,
    0x11,
    0x08,
    h >> 8,
    h & 0xff,
    w >> 8,
    w & 0xff,
    0x03,
    0x01,
    0x22,
    0x00,
    0x02,
    0x11,
    0x01,
    0x03,
    0x11,
    0x01,
  ]);

const gif = (w: number, h: number) =>
  new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, w & 0xff, w >> 8, h & 0xff, h >> 8, 0, 0]);

describe("sniffEmailImage", () => {
  it("reads PNG, JPEG and GIF and their size from the bytes", () => {
    expect(sniffEmailImage(png(300, 120))).toEqual({
      contentType: "image/png",
      width: 300,
      height: 120,
    });
    expect(sniffEmailImage(jpeg(640, 480))).toEqual({
      contentType: "image/jpeg",
      width: 640,
      height: 480,
    });
    expect(sniffEmailImage(gif(48, 32))).toEqual({
      contentType: "image/gif",
      width: 48,
      height: 32,
    });
  });
  it("refuses anything else and cut-off files", () => {
    expect(
      sniffEmailImage(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>')),
    ).toBeNull();
    expect(sniffEmailImage(new TextEncoder().encode("RIFF....WEBPVP8 "))).toBeNull();
    expect(sniffEmailImage(png(10, 10).slice(0, 12))).toBeNull();
    expect(
      sniffEmailImage(new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 4, 0, 0, 0, 0, 0, 0])),
    ).toBeNull();
    expect(sniffEmailImage(new Uint8Array())).toBeNull();
  });
});

describe("the logo box", () => {
  it("is as high as the slider says, keeps the picture's shape and never gets too wide", () => {
    expect(emailLogoBox(48)).toEqual({ width: 48, height: 48 });
    expect(emailLogoBox(40, { width: 200, height: 100 })).toEqual({ width: 80, height: 40 });
    expect(emailLogoBox(96, { width: 1000, height: 100 })).toEqual({
      width: EMAIL_LOGO_MAX_WIDTH,
      height: 24,
    });
    expect(clampEmailLogoSize(500)).toBe(96);
    expect(clampEmailLogoSize(3)).toBe(24);
    expect(clampEmailLogoSize("big")).toBe(48);
  });
});

/** WCAG relative luminance contrast of two #rrggbb colours. */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

describe("the tone badges", () => {
  it("each character reads on its fill (WCAG AA) and has a label in every language", () => {
    for (const [tone, style] of Object.entries(EMAIL_TONE_STYLES)) {
      expect(contrast(style.color, style.ink), tone).toBeGreaterThanOrEqual(4.5);
      for (const labels of Object.values(EMAIL_TONE_LABELS)) {
        expect(labels[tone as keyof typeof labels]).toBeTruthy();
      }
    }
    expect(Object.keys(EMAIL_TONE_STYLES).sort()).toEqual(
      EMAIL_TONES.filter((t) => t !== "none").sort(),
    );
  });
});

describe("cleanEmailImageName", () => {
  it("keeps a readable name without path or markup, with the extension of what the file is", () => {
    expect(cleanEmailImageName("C:\\fakepath\\Logo Kerst.JPEG", "image/jpeg")).toBe(
      "Logo Kerst.jpg",
    );
    expect(cleanEmailImageName('"><img src=x>.png', "image/png")).toBe("img srcx.png");
    expect(cleanEmailImageName("", "image/gif")).toBe("logo.gif");
    expect(cleanEmailImageName("x".repeat(500), "image/png")).toHaveLength(119);
  });
});

describe("renderEmail with a look", () => {
  const texts = emptyEmailTexts();
  texts.nl = {
    ...texts.nl,
    subject: "Terugroeping",
    heading: "Gebruik dit product niet meer",
    body: "Dag {{name}},\n\n> **Stop** met het gebruik.\n> Breng het terug naar de apotheek.\n\nBedankt.",
  };
  const base = {
    category: "service" as const,
    locale: "nl",
    texts,
    name: "Marie",
    footer: { shopName: "IGS-Pharma" },
    logoSrc: "cid:logo@x",
  };

  it("draws the tone's badge at the right of the heading, labelled, with a bar on the card", () => {
    const { html, text } = renderEmail({
      ...base,
      look: { tone: "danger", logoMode: "default", logoSize: 48 },
    });
    expect(html).toContain('aria-label="Belangrijk"');
    expect(html).toContain(`background:${EMAIL_TONE_STYLES.danger.color}`);
    expect(html).toContain(`border-top:4px solid ${EMAIL_TONE_STYLES.danger.color}`);
    // the note: a tinted box in the tone's colour, bold kept, in the text version too
    expect(html).toContain(`border-left:4px solid ${EMAIL_TONE_STYLES.danger.color}`);
    expect(html).toContain(
      '<strong style="color:#15212b;">Stop</strong> met het gebruik.<br>Breng',
    );
    expect(text).toContain("| Stop met het gebruik.\n| Breng het terug naar de apotheek.");
  });

  it("without a tone: no badge, no bar, the heading as before; a note in navy", () => {
    const { html } = renderEmail(base);
    expect(html).not.toContain("aria-label=");
    expect(html).not.toContain("border-top:4px");
    expect(html).toContain('<h1 style="margin:0 0 20px;');
    expect(html).toContain("border-left:4px solid #0f4c6e");
  });

  it("a badge without a heading still shows", () => {
    const t = emptyEmailTexts();
    t.nl = { ...t.nl, subject: "S", body: "Tekst" };
    const { html } = renderEmail({
      ...base,
      texts: t,
      look: { tone: "success", logoMode: "default", logoSize: 48 },
    });
    expect(html).toContain('aria-label="Gelukt"');
    expect(html).not.toContain("<h1");
  });

  it("sizes the logo, keeps its shape, and leaves it out (and the word) when there is none", () => {
    const sized = renderEmail({
      ...base,
      look: { tone: "none", logoMode: "custom", logoSize: 32 },
      logoNatural: { width: 300, height: 100 },
    });
    expect(sized.html).toContain('src="cid:logo@x" width="96" height="32" alt="IGS-Pharma"');
    const none = renderEmail({ ...base, look: { tone: "none", logoMode: "none", logoSize: 48 } });
    expect(none.html).not.toContain("<img");
    expect(none.html).not.toContain("Apotheek");
  });
});
