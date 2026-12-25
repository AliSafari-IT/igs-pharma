/**
 * How an e-mail looks, beyond its words (igs-pharma e-mail centre): which logo sits in the top right
 * corner and how big, and the tone of the message, shown as a small round badge at the right of the
 * heading (and in the colour of a `> ` note). The rules themselves are shared with the other ASafariM
 * apps in `@asafarim/email-templates`; this file keeps IGS-Pharma's names for them.
 */
import { DEFAULT_EMAIL_COLORS, type EmailTone, layoutCopy } from "@asafarim/email-templates";

export {
  DEFAULT_EMAIL_LOOK,
  EMAIL_IMAGE_LIMITS,
  EMAIL_IMAGE_TYPES,
  EMAIL_LOGO_MAX_WIDTH,
  EMAIL_LOGO_MODES,
  EMAIL_LOGO_SIZE,
  EMAIL_TONES,
  EMAIL_TONE_STYLES,
  clampEmailLogoSize,
  cleanEmailImageName,
  emailLogoBox,
  isEmailLogoMode,
  isEmailTone,
  sniffEmailImage,
  type EmailImageType,
  type EmailLogoMode,
  type EmailLook,
  type EmailTone,
  type EmailToneStyle,
  type SniffedEmailImage,
} from "@asafarim/email-templates";

/** The note box when the mail has no tone: the brand's navy on its light tint. */
export const EMAIL_NOTE_NEUTRAL = {
  color: DEFAULT_EMAIL_COLORS.primary,
  soft: DEFAULT_EMAIL_COLORS.primarySoft,
} as const;

type ToneLabels = Readonly<Record<Exclude<EmailTone, "none">, string>>;

/** What a screen reader says for the badge, in the mail's language. */
export const EMAIL_TONE_LABELS: Readonly<Record<"nl" | "fr" | "de" | "en", ToneLabels>> = {
  nl: layoutCopy("nl").tones,
  fr: layoutCopy("fr").tones,
  de: layoutCopy("de").tones,
  en: layoutCopy("en").tones,
};
