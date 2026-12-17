import { describe, expect, it } from "vitest";

import {
  type EmailTexts,
  WELCOME_TEXTS,
  emptyEmailTexts,
  isValidEmailLink,
  renderEmail,
  resolveEmailText,
  validateEmailTemplate,
} from "./email";

const footer = {
  shopName: "IGS-Pharma",
  street: "Kerkstraat 1",
  postalCode: "1000",
  city: "Brussel",
  phone: "[phone number]",
  email: "info@igs-pharma.be",
  vatNumber: "BE 0739.742.487",
};

const texts = (patch: Partial<Record<keyof EmailTexts, Partial<EmailTexts["nl"]>>>): EmailTexts => {
  const base = emptyEmailTexts();
  for (const [locale, value] of Object.entries(patch)) {
    base[locale as keyof EmailTexts] = { ...base[locale as keyof EmailTexts], ...value };
  }
  return base;
};

describe("isValidEmailLink", () => {
  it("accepts https links and shop paths only", () => {
    expect(isValidEmailLink("https://igs-pharma.be/nl")).toBe(true);
    expect(isValidEmailLink("/nl/search")).toBe(true);
    expect(isValidEmailLink("http://igs-pharma.be")).toBe(false);
    expect(isValidEmailLink("javascript:alert(1)")).toBe(false);
    expect(isValidEmailLink("//evil.example/x")).toBe(false);
    expect(isValidEmailLink("/nl/<script>")).toBe(false);
    expect(isValidEmailLink("")).toBe(false);
  });
});

describe("validateEmailTemplate", () => {
  it("needs a name and the Dutch subject and message", () => {
    const issues = validateEmailTemplate({ name: " ", texts: emptyEmailTexts() });
    expect(issues).toEqual(
      expect.arrayContaining([
        { path: "name", code: "required" },
        { path: "subject.nl", code: "required" },
        { path: "body.nl", code: "required" },
      ]),
    );
  });

  it("refuses a bad link and a button without one, per language after the fallback", () => {
    const issues = validateEmailTemplate({
      name: "Spring",
      texts: texts({
        nl: { subject: "Lente", body: "Hallo", buttonText: "Kijk" },
        fr: { buttonUrl: "javascript:x" },
      }),
    });
    expect(issues).toEqual(
      expect.arrayContaining([
        { path: "buttonUrl.nl", code: "link_needed" },
        { path: "buttonUrl.fr", code: "invalid_link" },
        { path: "buttonUrl.de", code: "link_needed" },
      ]),
    );
  });

  it("accepts the welcome starter copy", () => {
    expect(validateEmailTemplate({ name: "Welcome mail", texts: WELCOME_TEXTS })).toEqual([]);
  });
});

describe("resolveEmailText", () => {
  it("takes each empty field from Dutch", () => {
    const t = texts({
      nl: { subject: "NL subject", body: "NL body", heading: "NL heading" },
      fr: { subject: "FR subject" },
    });
    expect(resolveEmailText(t, "fr")).toMatchObject({
      subject: "FR subject",
      heading: "NL heading",
      body: "NL body",
    });
    expect(resolveEmailText(t, "xx").subject).toBe("NL subject");
  });
});

describe("renderEmail", () => {
  it("renders the welcome mail in the customer's language with their name", () => {
    const mail = renderEmail({
      category: "system",
      locale: "fr",
      texts: WELCOME_TEXTS,
      name: "Marie",
      footer,
      shopUrl: "https://igs-pharma.be",
    });
    expect(mail.subject).toBe("Bienvenue chez IGS-Pharma, Marie");
    expect(mail.html).toContain('lang="fr"');
    expect(mail.html).toContain("Bonjour Marie,");
    // the button path resolves against the shop
    expect(mail.html).toContain('href="https://igs-pharma.be/fr"');
    expect(mail.text).toContain("Découvrir la boutique: https://igs-pharma.be/fr");
    // a list with check marks
    expect(mail.html).toContain("&#10003;");
    // an account mail carries no unsubscribe link
    expect(mail.html).not.toContain("/account/privacy");
  });

  it("tidies a greeting when the name is unknown", () => {
    const mail = renderEmail({
      category: "system",
      locale: "nl",
      texts: WELCOME_TEXTS,
      name: "",
      footer,
    });
    expect(mail.subject).toBe("Welkom bij IGS-Pharma,");
    expect(mail.text).toContain("Dag,");
  });

  it("escapes everything the staff typed and keeps only safe links", () => {
    const mail = renderEmail({
      category: "service",
      locale: "nl",
      texts: texts({
        nl: {
          subject: "Hi\r\nBcc: x@y",
          body: '<img src=x onerror=alert(1)> **vet** [ok](/nl/search) [bad](javascript:alert(1)) "q"',
          buttonText: "Go",
          buttonUrl: "https://igs-pharma.be/nl?a=1&b=2",
        },
      }),
      name: "<b>Eve</b>",
      footer,
      shopUrl: "https://igs-pharma.be",
    });
    expect(mail.subject).toBe("Hi Bcc: x@y");
    expect(mail.html).not.toContain("<img");
    expect(mail.html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(mail.html).toContain('<strong style="color:#15212b;">vet</strong>');
    expect(mail.html).toContain('href="https://igs-pharma.be/nl/search"');
    expect(mail.html).not.toContain("javascript:");
    expect(mail.html).toContain('href="https://igs-pharma.be/nl?a=1&amp;b=2"');
    expect(mail.html).toContain("&quot;q&quot;");
  });

  it("gives a commercial mail its reason and the way to unsubscribe", () => {
    const mail = renderEmail({
      category: "promotional",
      locale: "de",
      texts: texts({ nl: { subject: "Aanbod", body: "Tekst" } }),
      name: "Jan",
      footer,
      shopUrl: "https://igs-pharma.be",
    });
    expect(mail.html).toContain('href="https://igs-pharma.be/de/account/privacy"');
    expect(mail.text).toContain("E-Mail-Einstellungen ändern oder abmelden");
    expect(mail.text).toContain("Neuigkeiten und Angebote");
  });

  it("leaves stand-in footer values out", () => {
    const mail = renderEmail({
      category: "service",
      locale: "en",
      texts: texts({ nl: { subject: "S", body: "B" } }),
      name: "",
      footer,
    });
    expect(mail.html).not.toContain("[phone number]");
    expect(mail.text).toContain("info@igs-pharma.be");
    expect(mail.text).toContain("VAT BE 0739.742.487");
  });

  it("drops a path link and the button when the shop's address is unknown", () => {
    const mail = renderEmail({
      category: "service",
      locale: "nl",
      texts: texts({
        nl: { subject: "S", body: "Zie [hier](/nl/search)", buttonText: "Go", buttonUrl: "/nl" },
      }),
      name: "",
      footer,
    });
    expect(mail.html).not.toContain("href=");
    expect(mail.html).toContain("Zie hier");
  });
});
