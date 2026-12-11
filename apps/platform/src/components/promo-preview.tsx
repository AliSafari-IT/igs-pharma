"use client";

import {
  PROMO_LOCALES,
  type PromoContent,
  type PromoLocale,
  resolvePublicPromo,
} from "@igs/config";
import { cn } from "@igs/ui";
import { useState } from "react";

const TAB: Record<PromoLocale, string> = { nl: "NL", fr: "FR", de: "DE", en: "EN" };
const NAME: Record<PromoLocale, string> = {
  nl: "Dutch",
  fr: "French",
  de: "German",
  en: "English",
};

/**
 * What a visitor sees, per language, exactly as the storefront resolves it (the same
 * `resolvePublicPromo`): fallbacks to Dutch included. Not the live modal, a card of it.
 */
export function PromoPreview({ content }: { readonly content: PromoContent }) {
  const [locale, setLocale] = useState<PromoLocale>("nl");
  const promo = resolvePublicPromo(content, 1, locale);
  return (
    <section
      aria-labelledby="promo-preview-title"
      className="grid gap-3"
      data-testid="promo-preview"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="promo-preview-title" className="font-display text-xl font-semibold">
          Preview
        </h2>
        <div role="tablist" aria-label="Preview language" className="flex gap-1">
          {PROMO_LOCALES.map((l) => (
            <button
              key={l}
              type="button"
              role="tab"
              id={`promo-preview-tab-${l}`}
              aria-selected={locale === l}
              aria-controls="promo-preview-panel"
              aria-label={NAME[l]}
              onClick={() => setLocale(l)}
              className={cn(
                "min-h-9 min-w-10 rounded-[var(--radius-md)] px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]",
                locale === l
                  ? "bg-[var(--color-primary)] text-[var(--color-on-primary)]"
                  : "text-[var(--color-text)] hover:bg-[var(--color-surface-2)]",
              )}
            >
              {TAB[l]}
            </button>
          ))}
        </div>
      </div>
      <div
        role="tabpanel"
        id="promo-preview-panel"
        aria-labelledby={`promo-preview-tab-${locale}`}
        lang={locale}
        className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] shadow-[var(--shadow-card)]"
      >
        {promo ? (
          <>
            <video
              key={promo.videoSrc}
              src={promo.videoSrc}
              controls
              muted
              playsInline
              preload="metadata"
              className="aspect-video w-full bg-[var(--color-text)]"
            />
            <div className="grid gap-2 p-4">
              <p className="font-display text-xl font-semibold">{promo.title}</p>
              {promo.text ? <p className="text-[var(--color-text-subtle)]">{promo.text}</p> : null}
              {promo.button ? (
                <span className="mt-1 inline-flex w-fit rounded-[var(--radius-md)] bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-[var(--color-on-primary)]">
                  {promo.button.label}
                </span>
              ) : null}
            </div>
          </>
        ) : (
          <p className="p-6 text-[var(--color-text-subtle)]">Upload a video to see the preview.</p>
        )}
      </div>
    </section>
  );
}
