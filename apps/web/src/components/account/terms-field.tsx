"use client";

import type { ContentLocale } from "@igs/module-catalog";
import { FieldError } from "@igs/ui";
import { useTranslations } from "next-intl";
import type { InputHTMLAttributes } from "react";

import { LegalLink } from "../legal-link";

interface Props extends Pick<InputHTMLAttributes<HTMLInputElement>, "checked" | "onChange"> {
  readonly id: string;
  readonly locale: ContentLocale;
  readonly error?: string | undefined;
}

/**
 * "I agree to the terms" (igs-pharma#305): a required checkbox that always starts empty, and under it
 * where the privacy policy is. The policy has no checkbox on purpose: an account rests on a contract,
 * not on consent (GDPR), so the customer is informed, never asked to agree to it.
 */
export function TermsField({ id, locale, error, ...input }: Props) {
  const t = useTranslations("account");
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-1.5">
      <label className="flex min-h-[44px] items-start gap-3 py-2" htmlFor={id}>
        <input
          {...input}
          id={id}
          type="checkbox"
          name="acceptTerms"
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="mt-1 size-5 shrink-0"
          data-testid="accept-terms"
        />
        <span>
          {t.rich("termsAgree", {
            terms: (chunks) => (
              <LegalLink locale={locale} document="terms">
                {chunks}
              </LegalLink>
            ),
          })}
        </span>
      </label>
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
      <p className="text-sm text-[var(--color-text-subtle)]" data-testid="privacy-line">
        {t.rich("privacyInform", {
          privacy: (chunks) => (
            <LegalLink locale={locale} document="privacy">
              {chunks}
            </LegalLink>
          ),
        })}
      </p>
    </div>
  );
}
