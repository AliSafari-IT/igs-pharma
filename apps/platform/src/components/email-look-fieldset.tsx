"use client";

import {
  EMAIL_IMAGE_LIMITS,
  EMAIL_LOGO_SIZE,
  EMAIL_TONE_STYLES,
  type EmailLogoMode,
  type EmailTone,
} from "@igs/config";
import { Button, cn } from "@igs/ui";
import { useRef, useState, useTransition } from "react";

import { archiveEmailImageAction } from "../app/emails/actions";
import { IMAGE_ISSUES, TONE_CHOICES, emailErrorMessage, emailFieldMessage } from "./email-labels";

export interface LookState {
  readonly tone: EmailTone;
  readonly logoMode: EmailLogoMode;
  readonly logoImageId: string | null;
  readonly logoSize: number;
}

export interface LookImage {
  readonly id: string;
  readonly filename: string;
  readonly width: number;
  readonly height: number;
  readonly byteSize: number;
  readonly usedBy: number;
}

interface Props {
  readonly look: LookState;
  readonly onChange: (patch: Partial<LookState>) => void;
  readonly images: readonly LookImage[];
  readonly onImages: (images: LookImage[]) => void;
  readonly canEdit: boolean;
  /** The issue code of the `logoImageId` field after a refused save. */
  readonly logoIssue?: string | undefined;
}

/** `&#10003;` → `✓`: the badge characters are HTML entities for the mail. */
const glyphOf = (glyph: string) =>
  glyph.replace(/&#(\d+);/g, (_m, code: string) => String.fromCodePoint(Number(code)));

/** The round badge as the mail draws it (the mail's own colours, so staff see what customers see). */
export function ToneBadge({
  tone,
  size = 32,
}: { readonly tone: EmailTone; readonly size?: number }) {
  if (tone === "none") {
    return (
      <span
        aria-hidden
        style={{ width: size, height: size }}
        className="inline-flex shrink-0 items-center justify-center rounded-full border border-dashed border-[var(--color-border-strong)] text-xs text-[var(--color-text-subtle)]"
      >
        –
      </span>
    );
  }
  const style = EMAIL_TONE_STYLES[tone];
  return (
    <span
      aria-hidden
      style={{
        width: size,
        height: size,
        background: style.color,
        color: style.ink,
        fontSize: Math.round(size * 0.55),
        fontFamily: style.serif ? "Georgia, serif" : "Arial, sans-serif",
        fontStyle: style.serif ? "italic" : "normal",
      }}
      className="inline-flex shrink-0 items-center justify-center rounded-full font-bold leading-none"
    >
      {glyphOf(style.glyph)}
    </span>
  );
}

const kb = (bytes: number) => `${Math.max(1, Math.round(bytes / 1024))} KB`;

const LOGO_CHOICES: readonly { value: EmailLogoMode; label: string; hint: string }[] = [
  { value: "default", label: "IGS-Pharma logo", hint: "The pharmacy's own mark." },
  { value: "custom", label: "An image of my own", hint: "Upload a PNG, JPG or GIF." },
  { value: "none", label: "No logo", hint: "Only the shop's name in the band." },
];

/**
 * The look of an e-mail: the logo (the IGS-Pharma mark, an uploaded image, or none) with a slider
 * for its size, and the tone icon at the right of the heading. Every change shows in the preview at
 * once; it is saved with the rest of the form.
 */
export function EmailLookFieldset({ look, onChange, images, onImages, canEdit, logoIssue }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [removing, startRemoving] = useTransition();
  const selected = images.find((image) => image.id === look.logoImageId) ?? null;

  async function upload(file: File) {
    setUploadError(null);
    if (file.size > EMAIL_IMAGE_LIMITS.bytes) {
      setUploadError(IMAGE_ISSUES.size ?? null);
      return;
    }
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch("/api/emails/images", { method: "POST", body });
      const answer = (await response.json().catch(() => ({}))) as {
        id?: string;
        filename?: string;
        width?: number;
        height?: number;
        byteSize?: number;
        error?: string;
        fields?: { path: string; code: string }[];
      };
      if (!response.ok || !answer.id) {
        const issue = answer.fields?.find((f) => f.path === "file")?.code;
        setUploadError((issue && IMAGE_ISSUES[issue]) || emailErrorMessage(answer.error));
        return;
      }
      const added: LookImage = {
        id: answer.id,
        filename: answer.filename ?? file.name,
        width: answer.width ?? 0,
        height: answer.height ?? 0,
        byteSize: answer.byteSize ?? file.size,
        usedBy: 0,
      };
      onImages([added, ...images.filter((image) => image.id !== added.id)]);
      onChange({ logoMode: "custom", logoImageId: added.id });
    } catch {
      setUploadError("The upload did not work. Check the connection and try again.");
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  function remove(image: LookImage) {
    startRemoving(async () => {
      const result = await archiveEmailImageAction(image.id);
      if (result.error) {
        setUploadError(emailErrorMessage(result.error));
        return;
      }
      onImages(images.filter((i) => i.id !== image.id));
      if (look.logoImageId === image.id) onChange({ logoMode: "default", logoImageId: null });
    });
  }

  return (
    <fieldset
      className="grid gap-5 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4"
      disabled={!canEdit}
      data-testid="email-look"
    >
      <legend className="px-1 font-display text-xl font-semibold">Look</legend>

      <div className="grid gap-2">
        <p className="font-semibold" id="email-logo-label">
          Logo in the top right corner
        </p>
        <div
          role="radiogroup"
          aria-labelledby="email-logo-label"
          className="grid gap-2 sm:grid-cols-3"
        >
          {LOGO_CHOICES.map((choice) => (
            <label
              key={choice.value}
              className={cn(
                "flex cursor-pointer flex-col gap-0.5 rounded-[var(--radius-md)] border p-3 text-sm",
                look.logoMode === choice.value
                  ? "border-[var(--color-primary)] bg-[var(--color-primary-subtle)]"
                  : "border-[var(--color-border)]",
              )}
            >
              <span className="flex items-center gap-2 font-medium">
                <input
                  type="radio"
                  name="email-logo-mode"
                  value={choice.value}
                  checked={look.logoMode === choice.value}
                  onChange={() =>
                    onChange(
                      choice.value === "custom"
                        ? {
                            logoMode: "custom",
                            logoImageId: look.logoImageId ?? images[0]?.id ?? null,
                          }
                        : { logoMode: choice.value, logoImageId: null },
                    )
                  }
                  data-testid={`email-logo-${choice.value}`}
                />
                {choice.label}
              </span>
              <span className="text-[var(--color-text-subtle)]">{choice.hint}</span>
            </label>
          ))}
        </div>

        {look.logoMode === "custom" ? (
          <div className="grid gap-3 rounded-[var(--radius-md)] border border-[var(--color-border)] p-3">
            {images.length > 0 ? (
              <div
                role="radiogroup"
                aria-label="Your images"
                className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2"
              >
                {images.map((image) => (
                  <label
                    key={image.id}
                    className={cn(
                      "flex cursor-pointer flex-col items-center gap-1 rounded-[var(--radius-md)] border p-2 text-center text-xs",
                      look.logoImageId === image.id
                        ? "border-2 border-[var(--color-primary)]"
                        : "border-[var(--color-border)]",
                    )}
                    title={image.filename}
                  >
                    <input
                      type="radio"
                      name="email-logo-image"
                      className="sr-only"
                      checked={look.logoImageId === image.id}
                      onChange={() => onChange({ logoMode: "custom", logoImageId: image.id })}
                    />
                    <span className="flex h-16 w-full items-center justify-center rounded-[var(--radius-sm)] bg-[var(--color-surface-2)]">
                      <img
                        src={`/api/emails/images/${image.id}`}
                        alt=""
                        className="max-h-14 max-w-full object-contain"
                      />
                    </span>
                    <span className="w-full truncate">{image.filename}</span>
                    <span className="text-[var(--color-text-subtle)]">
                      {image.width}×{image.height} · {kb(image.byteSize)}
                    </span>
                  </label>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[var(--color-text-subtle)]">
                No images yet. Upload your first one below.
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={fileInput}
                type="file"
                accept="image/png,image/jpeg,image/gif"
                className="sr-only"
                id="email-logo-file"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void upload(file);
                }}
                data-testid="email-logo-file"
              />
              <Button
                type="button"
                variant="secondary"
                loading={uploading}
                onClick={() => fileInput.current?.click()}
              >
                {images.length > 0 ? "Upload another image" : "Upload an image"}
              </Button>
              {selected && selected.usedBy === 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  loading={removing}
                  onClick={() => remove(selected)}
                  data-testid="email-logo-remove"
                >
                  Remove “{selected.filename}” from the list
                </Button>
              ) : null}
            </div>
            <p className="text-sm text-[var(--color-text-subtle)]">
              PNG, JPG or GIF, at most 512 KB. A square picture or a wide word mark both work; a
              transparent or light background looks best on the navy band. The image is sent inside
              each e-mail, so it shows even when the reader's mail program blocks pictures from the
              web.
            </p>
            {uploadError ? (
              <p role="alert" className="text-sm text-[var(--color-error-text)]">
                {uploadError}
              </p>
            ) : null}
            {logoIssue ? (
              <p role="alert" className="text-sm text-[var(--color-error-text)]">
                {logoIssue === "required"
                  ? "Pick an image, or choose another logo."
                  : emailFieldMessage(logoIssue)}
              </p>
            ) : null}
          </div>
        ) : null}

        {look.logoMode !== "none" ? (
          <div className="grid gap-1">
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor="email-logo-size" className="text-sm font-medium">
                Logo size
              </label>
              <span className="text-sm tabular-nums text-[var(--color-text-subtle)]">
                {look.logoSize} px high
                {look.logoSize !== EMAIL_LOGO_SIZE.default ? (
                  <>
                    {" · "}
                    <button
                      type="button"
                      className="underline"
                      onClick={() => onChange({ logoSize: EMAIL_LOGO_SIZE.default })}
                    >
                      reset
                    </button>
                  </>
                ) : null}
              </span>
            </div>
            <input
              id="email-logo-size"
              type="range"
              min={EMAIL_LOGO_SIZE.min}
              max={EMAIL_LOGO_SIZE.max}
              step={EMAIL_LOGO_SIZE.step}
              value={look.logoSize}
              onChange={(event) => onChange({ logoSize: Number(event.target.value) })}
              className="w-full accent-[var(--color-primary)]"
              data-testid="email-logo-size"
            />
            <div className="flex justify-between text-xs text-[var(--color-text-subtle)]">
              <span>Small</span>
              <span>Large</span>
            </div>
          </div>
        ) : null}
      </div>

      <div className="grid gap-2">
        <p className="font-semibold" id="email-tone-label">
          Icon next to the heading
        </p>
        <p className="-mt-1 text-sm text-[var(--color-text-subtle)]">
          A round icon at the right of the heading, so the customer feels at a glance what kind of
          message it is. Lines starting with <code>&gt; </code> in the message get a box in the same
          colour.
        </p>
        <div
          role="radiogroup"
          aria-labelledby="email-tone-label"
          className="grid grid-cols-2 gap-2 sm:grid-cols-4"
        >
          {TONE_CHOICES.map((choice) => (
            <label
              key={choice.value}
              title={choice.hint}
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded-[var(--radius-md)] border p-2 text-sm",
                look.tone === choice.value
                  ? "border-2 border-[var(--color-primary)]"
                  : "border-[var(--color-border)]",
              )}
            >
              <input
                type="radio"
                name="email-tone"
                value={choice.value}
                className="sr-only"
                checked={look.tone === choice.value}
                onChange={() => onChange({ tone: choice.value })}
                data-testid={`email-tone-${choice.value}`}
              />
              <ToneBadge tone={choice.value} size={28} />
              <span className="flex flex-col">
                <span className="font-medium">{choice.label}</span>
                <span className="text-xs text-[var(--color-text-subtle)]">{choice.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </div>
    </fieldset>
  );
}
