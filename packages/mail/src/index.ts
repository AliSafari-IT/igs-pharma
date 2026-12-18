import { createTransport } from "nodemailer";

/**
 * Mail over SMTP (igs-pharma#114, D-044). THE only place that talks to a mail server, and only the
 * worker imports it (the boundaries rule enforces it): a request never sends mail (D-019).
 *
 * Every mail arrives here rendered already: the account, order and e-mail centre mails all come out
 * of the e-mail centre's one branded layout (`renderEmail` in `@igs/config`, igs-pharma#298), with the
 * words the owner set in the back-office. This package only checks the address and the subject and
 * hands the mail to the server, with the inline images its HTML points at (the logo).
 *
 * Nothing here logs an address, a name or a link, and the result carries none of them.
 */
export interface RenderedMail {
  readonly subject: string;
  readonly text: string;
  readonly html: string;
}

/** A mail already rendered, to one address. */
export interface SendRenderedMailInput extends RenderedMail {
  readonly to: string;
  /** Images of this mail only (an uploaded logo), next to the mailer's own `inlineImages`. */
  readonly inlineImages?: readonly InlineImage[] | undefined;
}

/** An image the HTML shows by content id (`<img src="cid:…">`), sent inside the mail. */
export interface InlineImage {
  readonly cid: string;
  readonly filename: string;
  readonly contentType: string;
  /** The image's bytes, base64. */
  readonly base64: string;
}

/** The slice of a nodemailer transport the mailer uses (a fake in tests). */
export interface MailTransport {
  sendMail(message: {
    from: string;
    to: string;
    subject: string;
    text: string;
    html: string;
    attachments?: {
      filename: string;
      content: string;
      encoding: "base64";
      contentType: string;
      cid: string;
      contentDisposition: "inline";
    }[];
  }): Promise<unknown>;
}

export interface Mailer {
  sendRendered(input: SendRenderedMailInput): Promise<void>;
}

export interface MailerOptions {
  /** `smtp://host:port` or `smtps://user:pass@host:port`. */
  readonly smtpUrl: string;
  /** The From header, e.g. `IGS-Pharma <no-reply@example.be>`. */
  readonly from: string;
  /** Images sent inside each mail whose HTML points at them (`cid:`); the others are left out. */
  readonly inlineImages?: readonly InlineImage[];
  /** A replacement transport, for tests. */
  readonly transport?: MailTransport;
}

/** A single address: no line breaks, no list, nothing a header could be injected through. */
const ADDRESS = /^[^\s<>,;"\\]+@[^\s<>,;"\\]+$/;

export function createMailer(options: MailerOptions): Mailer {
  const transport: MailTransport = options.transport ?? createTransport(options.smtpUrl);
  return {
    sendRendered: async ({ to, subject, text, html, inlineImages }) => {
      if (!ADDRESS.test(to)) throw new Error("mail.address_invalid");
      // a subject is a header: one line, whatever the template held
      const oneLine = subject.replace(/[\r\n]+/g, " ").trim();
      if (oneLine === "") throw new Error("mail.subject_missing");
      const seen = new Set<string>();
      const attachments = [...(options.inlineImages ?? []), ...(inlineImages ?? [])]
        // only the images the HTML shows, each once
        .filter((image) => {
          if (seen.has(image.cid) || !html.includes(`cid:${image.cid}`)) return false;
          seen.add(image.cid);
          return true;
        })
        .map((image) => ({
          filename: image.filename,
          content: image.base64,
          encoding: "base64" as const,
          contentType: image.contentType,
          cid: image.cid,
          contentDisposition: "inline" as const,
        }));
      await transport.sendMail({
        from: options.from,
        to,
        subject: oneLine,
        text,
        html,
        ...(attachments.length > 0 ? { attachments } : {}),
      });
    },
  };
}

export interface MailSettings {
  readonly SMTP_URL?: string | undefined;
  readonly MAIL_FROM?: string | undefined;
}

/**
 * The mailer for the configured SMTP server. Throws `mail.not_configured` when `SMTP_URL` or
 * `MAIL_FROM` is missing: the job that tried fails and is retried, so a mail is delayed, never lost
 * and never "sent" to nowhere.
 */
export function mailerFromEnv(
  settings: MailSettings,
  extra: Pick<MailerOptions, "inlineImages"> = {},
): Mailer {
  if (!settings.SMTP_URL || !settings.MAIL_FROM) {
    throw new Error("mail.not_configured: set SMTP_URL and MAIL_FROM");
  }
  return createMailer({ smtpUrl: settings.SMTP_URL, from: settings.MAIL_FROM, ...extra });
}
