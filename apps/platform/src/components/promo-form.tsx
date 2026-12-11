"use client";

import {
  PROMO_LIMITS,
  PROMO_LOCALES,
  type PromoContent,
  type PromoLocale,
  type PromoLocaleText,
  type PromoTexts,
} from "@igs/config";
import { Alert, Button, Label, Select, Stack, TextField, Textarea } from "@igs/ui";
import { useActionState, useEffect, useRef, useState } from "react";

import { type PromoState, bumpPromo, savePromo } from "../app/settings/promo/actions";
import {
  formatBytes,
  promoErrorMessage,
  promoFieldMessage,
  promoUploadMessage,
} from "./promo-labels";
import { PromoPreview } from "./promo-preview";

export interface PromoFormMedia {
  readonly id: string;
  readonly contentType: string;
  readonly byteSize: number;
}

interface Props {
  readonly initial: {
    readonly enabled: boolean;
    readonly startsAt: string | null;
    readonly endsAt: string | null;
    readonly defaultMediaId: string | null;
    readonly linkUrl: string;
    readonly texts: PromoTexts;
  };
  readonly media: readonly PromoFormMedia[];
  readonly rev: number;
  readonly contentVersion: number;
  readonly isDefault: boolean;
}

const NAME: Record<PromoLocale, string> = {
  nl: "Dutch",
  fr: "French",
  de: "German",
  en: "English",
};

/** An ISO moment as the `datetime-local` input wants it, in the browser's time zone. */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
const fromLocalInput = (value: string): string | null => {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

/**
 * The "What's new video" editor (igs-pharma#268). Controlled, and the whole form travels as one JSON
 * field: the command checks every value again. Videos upload on their own (a route, 50 MB) and the
 * form keeps their ids; the preview on the right is what visitors get per language.
 */
export function PromoForm({ initial, media: initialMedia, rev, contentVersion, isDefault }: Props) {
  const [state, action, pending] = useActionState(savePromo, {} as PromoState);
  const [bumpState, bumpAction, bumping] = useActionState(bumpPromo, {} as PromoState);
  const [enabled, setEnabled] = useState(initial.enabled);
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [link, setLink] = useState(initial.linkUrl);
  const [texts, setTexts] = useState<PromoTexts>(initial.texts);
  const [defaultMediaId, setDefaultMediaId] = useState(initial.defaultMediaId);
  const [media, setMedia] = useState<readonly PromoFormMedia[]>(initialMedia);
  const [uploading, setUploading] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [submissionId, setSubmissionId] = useState(() => crypto.randomUUID());
  const form = useRef<HTMLFormElement>(null);

  // the browser's own time zone is only known here, after hydration
  useEffect(() => {
    setStartsAt(toLocalInput(initial.startsAt));
    setEndsAt(toLocalInput(initial.endsAt));
  }, [initial.startsAt, initial.endsAt]);
  useEffect(() => {
    if (state.done) setSubmissionId(crypto.randomUUID());
  }, [state]);

  const setText = (locale: PromoLocale, patch: Partial<PromoLocaleText>) =>
    setTexts((t) => ({ ...t, [locale]: { ...t[locale], ...patch } }));
  const infoOf = (id: string | null) => media.find((m) => m.id === id) ?? null;

  /** Uploads a video; `target` is `default` or a language. */
  async function upload(target: "default" | PromoLocale, file: File | undefined) {
    if (!file) return;
    setUploadError(null);
    setUploading(target);
    try {
      const body = new FormData();
      body.set("file", file);
      const response = await fetch("/api/promo/media", { method: "POST", body });
      const result = (await response.json().catch(() => ({}))) as Partial<PromoFormMedia> & {
        fields?: { code: string }[];
      };
      if (!response.ok || !result.id) {
        setUploadError(promoUploadMessage(response.status, result.fields));
        return;
      }
      const uploaded = result as PromoFormMedia;
      setMedia((m) => [...m, uploaded]);
      if (target === "default") setDefaultMediaId(uploaded.id);
      else setText(target, { mediaId: uploaded.id });
    } catch {
      setUploadError("The upload did not work. Check your connection and try again.");
    } finally {
      setUploading(null);
    }
  }

  const content: PromoContent = {
    enabled,
    startsAt: null,
    endsAt: null,
    defaultMediaId,
    linkUrl: link.trim(),
    texts,
  };
  const payload = JSON.stringify({
    enabled,
    startsAt: fromLocalInput(startsAt),
    endsAt: fromLocalInput(endsAt),
    defaultMediaId,
    linkUrl: link.trim(),
    texts,
    expectedRev: rev,
  });
  const issue = (path: string) => promoFieldMessage(state.fields?.[path]);

  const videoRow = (target: "default" | PromoLocale, id: string | null, onRemove: () => void) => {
    const info = infoOf(id);
    const inputId = `promo-file-${target}`;
    return (
      <div className="grid gap-2">
        {info ? (
          <p className="text-sm" data-testid={`promo-video-${target}`}>
            Video uploaded ({info.contentType.replace("video/", "").replace("quicktime", "mov")},{" "}
            {formatBytes(info.byteSize)}).
          </p>
        ) : (
          <p className="text-sm text-[var(--color-text-subtle)]">
            {target === "default" ? "No video yet." : "Uses the shared video."}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <input
            id={inputId}
            type="file"
            accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
            className="sr-only"
            data-testid={inputId}
            onChange={(event) => {
              void upload(target, event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={uploading === target}
            disabled={uploading !== null}
            onClick={() => document.getElementById(inputId)?.click()}
          >
            {info ? "Replace video" : "Upload video"}
          </Button>
          {info ? (
            <Button type="button" variant="ghost" size="sm" onClick={onRemove}>
              Remove video
            </Button>
          ) : null}
        </div>
      </div>
    );
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <Stack gap={6}>
        <form ref={form} action={action} data-testid="promo-form" noValidate>
          <Stack gap={6}>
            <input type="hidden" name="payload" value={payload} />
            <input type="hidden" name="submissionId" value={submissionId} />

            <fieldset className="grid gap-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
              <legend className="px-1 font-display text-xl font-semibold">When it shows</legend>
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(event) => setEnabled(event.target.checked)}
                  className="mt-1 size-5"
                  data-testid="promo-enabled"
                />
                <span>
                  <span className="font-semibold">Show the promo</span>
                  <br />
                  <span className="text-sm text-[var(--color-text-subtle)]">
                    Off by default. Turned on, visitors of the open webshop see it once per version.
                  </span>
                </span>
              </label>
              {issue("defaultMediaId") ? (
                <p role="alert" className="text-sm text-[var(--color-error-text)]">
                  {issue("defaultMediaId")}
                </p>
              ) : null}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="promo-audience">Audience</Label>
                  <Select
                    id="promo-audience"
                    disabled
                    value="storefront"
                    onChange={() => undefined}
                  >
                    <option value="storefront">Webshop visitors</option>
                  </Select>
                </div>
                <div />
                <TextField
                  label="From"
                  type="datetime-local"
                  value={startsAt}
                  onChange={(event) => setStartsAt(event.target.value)}
                  error={issue("startsAt")}
                />
                <TextField
                  label="Until"
                  type="datetime-local"
                  value={endsAt}
                  onChange={(event) => setEndsAt(event.target.value)}
                  error={issue("endsAt")}
                />
              </div>
              <p className="text-sm text-[var(--color-text-subtle)]">
                Leave empty to start right away or to have no end date. Times are in your time zone.
              </p>
            </fieldset>

            <fieldset className="grid gap-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
              <legend className="px-1 font-display text-xl font-semibold">Video</legend>
              <p className="text-sm text-[var(--color-text-subtle)]">
                MP4, WebM or MOV, up to 50 MB. A short, compressed clip loads fastest. It plays
                muted by itself, so burn the captions into the picture. One video serves every
                language; add one per language below only if you need it.
              </p>
              {videoRow("default", defaultMediaId, () => setDefaultMediaId(null))}
              {uploadError ? (
                <Alert variant="error" title="Upload failed">
                  {uploadError}
                </Alert>
              ) : null}
            </fieldset>

            <fieldset className="grid gap-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
              <legend className="px-1 font-display text-xl font-semibold">Texts</legend>
              <Alert variant="info" title="Marketing texts only">
                A medicines shop may not make health claims here, and prescription medicines may not
                be advertised to the public (Belgian rules). Talk about the shop and how ordering
                works, not about what a product treats or cures.
              </Alert>
              {PROMO_LOCALES.map((locale) => (
                <fieldset
                  key={locale}
                  lang={locale}
                  className="grid gap-3 rounded-[var(--radius-md)] border border-[var(--color-border)] p-3"
                >
                  <legend className="px-1 font-semibold">{NAME[locale]}</legend>
                  <TextField
                    label={`Title${locale === "nl" ? "" : " (optional)"}`}
                    required={locale === "nl"}
                    maxLength={PROMO_LIMITS.title}
                    value={texts[locale].title}
                    onChange={(event) => setText(locale, { title: event.target.value })}
                    error={issue(`title.${locale}`)}
                    data-testid={`promo-title-${locale}`}
                  />
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`promo-text-${locale}`} required={locale === "nl"}>
                      {`Text${locale === "nl" ? "" : " (optional)"}`}
                    </Label>
                    <Textarea
                      id={`promo-text-${locale}`}
                      rows={3}
                      maxLength={PROMO_LIMITS.body}
                      value={texts[locale].text}
                      onChange={(event) => setText(locale, { text: event.target.value })}
                      invalid={Boolean(issue(`text.${locale}`))}
                    />
                    {issue(`text.${locale}`) ? (
                      <p role="alert" className="text-sm text-[var(--color-error-text)]">
                        {issue(`text.${locale}`)}
                      </p>
                    ) : null}
                  </div>
                  <TextField
                    label="Button text (optional)"
                    maxLength={PROMO_LIMITS.buttonText}
                    value={texts[locale].buttonText}
                    onChange={(event) => setText(locale, { buttonText: event.target.value })}
                    error={issue(`buttonText.${locale}`)}
                  />
                  <details>
                    <summary className="cursor-pointer text-sm font-medium">
                      A video for {NAME[locale]} only (optional)
                    </summary>
                    <div className="mt-2">
                      {videoRow(locale, texts[locale].mediaId, () =>
                        setText(locale, { mediaId: null }),
                      )}
                    </div>
                  </details>
                </fieldset>
              ))}
              <p className="text-sm text-[var(--color-text-subtle)]">
                Dutch is required. A language without a title, text or button label shows the Dutch
                one; a language without its own video plays the shared video.
              </p>
              <TextField
                label="Button link"
                value={link}
                maxLength={PROMO_LIMITS.link}
                onChange={(event) => setLink(event.target.value)}
                hint="A path in the shop (for example /search) or a link starting with https://."
                error={issue("linkUrl")}
                data-testid="promo-link"
              />
            </fieldset>

            {state.error ? (
              <Alert variant="error" title="That was not saved">
                {promoErrorMessage(state.error)}
              </Alert>
            ) : state.done === "saved" ? (
              <Alert variant="success" title="Saved">
                Visitors see the change within 5 minutes: the answer is cached for that long.
              </Alert>
            ) : null}
            <div>
              <Button type="submit" loading={pending} disabled={uploading !== null}>
                Save
              </Button>
            </div>
          </Stack>
        </form>

        <form
          action={bumpAction}
          className="grid gap-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4"
        >
          <input type="hidden" name="expectedRev" value={rev} />
          <h2 className="font-display text-xl font-semibold">Version {contentVersion}</h2>
          <p className="text-sm text-[var(--color-text-subtle)]">
            Visitors who closed the promo don't see it again until the version changes. Use this
            when you replace the video or texts and want everyone to see it once more.
          </p>
          {isDefault ? (
            <p className="text-sm text-[var(--color-text-subtle)]">Save the promo once first.</p>
          ) : null}
          {bumpState.error ? (
            <Alert variant="error" title="That did not work">
              {promoErrorMessage(bumpState.error)}
            </Alert>
          ) : bumpState.done ? (
            <Alert variant="success" title="Done">
              Everyone sees the promo again, within 5 minutes.
            </Alert>
          ) : null}
          <div>
            <Button type="submit" variant="secondary" loading={bumping} disabled={isDefault}>
              Show again to everyone
            </Button>
          </div>
        </form>
      </Stack>

      <div className="lg:sticky lg:top-4">
        <PromoPreview content={content} />
      </div>
    </div>
  );
}
