// Both sign-up forms (igs-pharma#305) as first shown: an empty, required checkbox with a real label for
// the terms, and the privacy policy linked without a checkbox. app-auth's Register waits for the tick.
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import de from "../../../packages/i18n/messages/de.json";
import en from "../../../packages/i18n/messages/en.json";
import fr from "../../../packages/i18n/messages/fr.json";
import nl from "../../../packages/i18n/messages/nl.json";
import { AppAuthRegister } from "../src/components/account/app-auth";
import { SignUpForm } from "../src/components/account/sign-up-form";
import { TermsField } from "../src/components/account/terms-field";

vi.mock("@asafarim/app-auth/react", () => ({
  Passkeys: () => null,
  Register: () => <div>packaged-register</div>,
  SignIn: () => null,
  SignOut: () => null,
}));

const messages = { nl, fr, de, en };
const LOCALES = ["nl", "fr", "de", "en"] as const;
type Locale = (typeof LOCALES)[number];

const render = (locale: Locale, node: ReactNode) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={messages[locale]} timeZone="Europe/Brussels">
      {node}
    </NextIntlClientProvider>,
  );

describe.each(LOCALES)("the sign-up forms in %s", (locale) => {
  const forms = {
    "better-auth": render(locale, <SignUpForm locale={locale} passwordMin={12} />),
    "app-auth": render(locale, <AppAuthRegister locale={locale} returnTo={`/${locale}/account`} />),
  };

  it.each(Object.entries(forms))("%s: one empty required checkbox and both links", (_, html) => {
    const boxes = html.match(/<input[^>]*type="checkbox"[^>]*>/g) ?? [];
    expect(boxes).toHaveLength(1);
    expect(boxes[0]).toContain('required=""');
    expect(boxes[0]).not.toContain("checked");
    expect(html).toContain('for="sign-up-terms"');
    for (const doc of ["terms", "privacy"]) {
      const link = html.match(new RegExp(`<a [^>]*href="/${locale}/legal/${doc}"[^>]*>`))?.[0];
      expect(link, doc).toContain('target="_blank"');
    }
  });

  it("app-auth: the packaged form is not there before the tick", () => {
    expect(forms["app-auth"]).not.toContain("packaged-register");
  });
});

it("the error is tied to the checkbox", () => {
  const html = render("en", <TermsField id="box" locale="en" error="Accept the terms" />);
  expect(html).toMatch(/<input[^>]*aria-invalid="true"[^>]*aria-describedby="box-error"/);
  expect(html).toContain('id="box-error"');
});
