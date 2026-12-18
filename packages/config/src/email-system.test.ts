import { describe, expect, it } from "vitest";

import {
  EMAIL_LOCALES,
  type EmailTexts,
  SAMPLE_EMAIL_VARIABLES,
  SYSTEM_EMAILS,
  SYSTEM_EMAIL_KEYS,
  SYSTEM_EMAIL_TEXTS,
  formatEmailAmount,
  renderEmail,
  validateEmailTemplate,
} from "./email";
import { EMAIL_LOGO_CID, EMAIL_LOGO_PNG_BASE64 } from "./email-logo";

const footer = { shopName: "IGS-Pharma", city: "Brussel", email: "info@igs-pharma.be" };
const SHOP = "https://igs-pharma.be";

const render = (key: (typeof SYSTEM_EMAIL_KEYS)[number], locale: string, variables = {}) =>
  renderEmail({
    category: "system",
    locale,
    texts: SYSTEM_EMAIL_TEXTS[key],
    name: "An",
    footer,
    shopUrl: SHOP,
    variables,
    reason: SYSTEM_EMAILS[key].reason,
    logoSrc: `cid:${EMAIL_LOGO_CID}`,
  });

describe("the automatic mails (e-mail centre)", () => {
  it("every one has starter words in four languages that pass its own checks", () => {
    for (const key of SYSTEM_EMAIL_KEYS) {
      const texts = SYSTEM_EMAIL_TEXTS[key];
      for (const locale of EMAIL_LOCALES) {
        expect(texts[locale].subject, `${key}/${locale}`).not.toBe("");
        expect(texts[locale].body, `${key}/${locale}`).not.toBe("");
      }
      expect(
        validateEmailTemplate({ name: SYSTEM_EMAILS[key].name, texts, systemKey: key }),
        key,
      ).toEqual([]);
    }
  });

  it("renders every one with its values: nothing left unfilled, the logo top right", () => {
    for (const key of SYSTEM_EMAIL_KEYS) {
      for (const locale of EMAIL_LOCALES) {
        const mail = render(key, locale, SAMPLE_EMAIL_VARIABLES);
        expect(`${mail.subject}${mail.text}${mail.html}`, `${key}/${locale}`).not.toMatch(/\{\{/);
        expect(mail.html).toContain(`<img src="cid:${EMAIL_LOGO_CID}"`);
        expect(mail.text).toContain("IGS-Pharma");
        for (const variable of SYSTEM_EMAILS[key].required) {
          expect(mail.text, `${key}/${locale}: ${variable}`).toContain(
            SAMPLE_EMAIL_VARIABLES[variable],
          );
        }
      }
    }
  });

  it("an order mail names its order in the subject; a code or a link never is in a subject", () => {
    for (const key of SYSTEM_EMAIL_KEYS) {
      for (const locale of EMAIL_LOCALES) {
        const { subject } = render(key, locale, SAMPLE_EMAIL_VARIABLES);
        if (SYSTEM_EMAILS[key].group === "orders") expect(subject).toContain("IGS-2026-000123");
        expect(subject, `${key}/${locale}`).not.toContain(SAMPLE_EMAIL_VARIABLES.code);
        expect(subject).not.toContain("https://");
      }
    }
    const issues = validateEmailTemplate({
      name: "Sign-in code",
      systemKey: "sign_in_code",
      texts: {
        ...SYSTEM_EMAIL_TEXTS.sign_in_code,
        en: { ...SYSTEM_EMAIL_TEXTS.sign_in_code.en, subject: "Your code: {{code}}" },
      },
    });
    expect(issues).toContainEqual({ path: "subject.en", code: "secret_in_subject" });
  });

  it("refuses words that drop a value the mail cannot go without, in any language", () => {
    const drop = (key: "sign_in_code" | "order_refund_initiated", locale: "nl" | "fr") => {
      const texts: EmailTexts = { ...SYSTEM_EMAIL_TEXTS[key] };
      texts[locale] = { ...texts[locale], body: "Hello" };
      return validateEmailTemplate({ name: "x", texts, systemKey: key });
    };
    expect(drop("sign_in_code", "nl")).toContainEqual({
      path: "body.nl",
      code: "placeholder_missing",
    });
    expect(drop("order_refund_initiated", "fr")).toContainEqual({
      path: "body.fr",
      code: "placeholder_missing",
    });
    // a link kept as the button counts; `{{link}}` is a valid button link for a mail that has one
    const reset = SYSTEM_EMAIL_TEXTS.reset_password;
    expect(reset.nl.body).not.toContain("{{link}}");
    expect(validateEmailTemplate({ name: "x", texts: reset, systemKey: "reset_password" })).toEqual(
      [],
    );
    // ... but not for an ordinary e-mail
    expect(validateEmailTemplate({ name: "x", texts: { ...reset } }).map((i) => i.code)).toContain(
      "invalid_link",
    );
  });

  it("the code stands out on a line of its own; the link is the button", () => {
    const code = render("sign_in_code", "nl", { code: "042917" });
    expect(code.text).toContain("\n    042917\n");
    expect(code.html).toMatch(/letter-spacing:8px;[^>]*>042917<\/span>/);
    const link = "http://localhost:3000/api/auth/reset-password/abc?callbackURL=%2Fnl";
    const reset = render("reset_password", "en", { link });
    expect(reset.html).toContain(`href="${link}"`);
    expect(reset.text).toContain(`Choose a new password: ${link}`);
    // a value never makes markup: it is escaped
    const name = renderEmail({
      category: "system",
      locale: "nl",
      texts: SYSTEM_EMAIL_TEXTS.order_received,
      name: "<b>An</b>",
      footer,
      variables: { reference: "<i>x</i>" },
    });
    expect(name.html).toContain("&lt;b&gt;An&lt;/b&gt;");
    expect(name.html).toContain("&lt;i&gt;x&lt;/i&gt;");
    expect(name.html).not.toContain("<i>x");
  });

  it("the shipped mail's button is the tracking link, and left out without one", () => {
    const url = "https://tracking.sendcloud.sc/forward?carrier=bpost&code=3232";
    const shipped = render("order_shipped", "nl", { reference: "IGS-1", tracking_link: url });
    expect(shipped.html).toContain(`href="${url.replace("&", "&amp;")}"`);
    const without = render("order_shipped", "nl", { reference: "IGS-1" });
    expect(without.html).not.toContain("Volg uw pakje");
    expect(without.text).not.toContain("tracking");
  });

  it("a payment received or a stock problem never says approved or ready (#157)", () => {
    // claims of approval, or that the order IS ready now (a promise to tell them later is fine)
    const approvedOrReady =
      /goedgekeurd|approuv|genehmigt|freigegeben|approved|ligt klaar|est prête|liegt (zur Abholung )?bereit|is ready/i;
    for (const key of ["order_received", "order_stock_short", "order_payment_failed"] as const) {
      for (const locale of EMAIL_LOCALES) {
        const { subject, text } = render(key, locale, SAMPLE_EMAIL_VARIABLES);
        expect(`${subject}\n${text}`, `${key}/${locale}`).not.toMatch(approvedOrReady);
      }
    }
  });

  it("a mail to an address without an account says why it came; amounts in the mail's language", () => {
    expect(render("register_code", "nl", { code: "042917" }).text).toContain(
      "omdat dit e-mailadres werd opgegeven",
    );
    expect(render("order_received", "nl", { reference: "IGS-1" }).text).toContain(
      "omdat u een account heeft",
    );
    expect(formatEmailAmount(1_250, "nl")).toBe("€ 12,50");
    expect(formatEmailAmount(1_250, "fr")).toBe("12,50 €");
    expect(formatEmailAmount(1_250, "en")).toBe("€12.50");
  });

  it("only the welcome and payment-failed mails can be switched off", () => {
    expect(SYSTEM_EMAIL_KEYS.filter((k) => SYSTEM_EMAILS[k].canSwitchOff)).toEqual([
      "welcome",
      "order_payment_failed",
    ]);
  });

  it("the logo is a PNG", () => {
    expect(Buffer.from(EMAIL_LOGO_PNG_BASE64, "base64").subarray(1, 4).toString()).toBe("PNG");
  });
});
