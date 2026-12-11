/** The English text staff see on the "What's new video" page (igs-pharma#268); the kernel carries codes only (D-006). */
const ERRORS: Record<string, string> = {
  "promo.promo_invalid": "Some details need a correction: see the fields marked below.",
  "promo.promo_stale":
    "Someone saved this page in the meantime. Reload the page to see their changes, then make yours again.",
  "promo.media_not_found": "A video you picked no longer exists. Upload it again.",
  "promo.media_invalid": "That file can't be used.",
  "promo.promo_not_found": "Save the promo once before you ask to show it again.",
  "kernel.forbidden": "Only the owner and the titular pharmacist can change the promo.",
  "kernel.validation_failed": "Some details are not valid. Reload the page and try again.",
};

export function promoErrorMessage(code: string | undefined): string {
  return (code && ERRORS[code]) || "That did not work. Try again in a moment.";
}

const ISSUES: Record<string, string> = {
  required: "Fill this in before you turn the promo on.",
  too_long: "This is too long.",
  invalid_link: "Use a path on the shop (for example /search) or a link starting with https://.",
  link_needed: "A button needs a link: fill in the button link, or clear this label.",
  invalid_window: "The end must be after the start.",
  video_needed: "Upload a video before you turn the promo on.",
};

export function promoFieldMessage(code: string | undefined): string | undefined {
  return code ? (ISSUES[code] ?? "This is not valid.") : undefined;
}

const UPLOAD_ERRORS: Record<string, string> = {
  size: "That video is too large: 50 MB at most.",
  type: "That is not an MP4, WebM or MOV video.",
  no_video:
    "That file holds no video (it may be cut off or sound only). Export it again and retry.",
};

/** The message after a refused upload. */
export function promoUploadMessage(
  status: number,
  fields: readonly { code: string }[] | undefined,
): string {
  if (status === 403) return "Only the owner and the titular pharmacist can upload videos.";
  const code = fields?.[0]?.code;
  return (code && UPLOAD_ERRORS[code]) || "The upload did not work. Try again.";
}

export function formatBytes(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
