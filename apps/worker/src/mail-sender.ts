import {
  EMAIL_LOGO_CID,
  EMAIL_LOGO_FILENAME,
  EMAIL_LOGO_PNG_BASE64,
  type EmailVariables,
  type SystemEmailKey,
  formatEmailAmount,
} from "@igs/config";
import { type MailSettings, type Mailer, mailerFromEnv } from "@igs/mail";
import type { MailSender, MailTemplate } from "@igs/module-identity";
import {
  type EmailSender,
  type RenderedSystemEmail,
  renderSystemEmail,
} from "@igs/module-messaging";
import type { OrderMailKind, OrderMailSender } from "@igs/module-orders";

/**
 * The worker's mail senders (igs-pharma#114, #157, #298). The identity and orders modules hand over
 * a mail (who, which one, its values); this renders it with the words of the back-office e-mail
 * centre, in the branded layout with the logo, and sends it through `@igs/mail`. The mailer is built
 * on the first mail, so a worker without SMTP settings still boots and runs its other jobs; the mail
 * job then fails with `mail.not_configured` and is retried (a delayed mail, never a lost one).
 */
export interface WorkerMailSettings extends MailSettings {
  /** The webshop's origin: the shop paths in a mail (`/nl/cart`) resolve against it. */
  readonly STOREFRONT_URL?: string | undefined;
}

/** Renders an automatic mail; `null` when the owner switched it off. Injected in tests. */
export type RenderSystemEmail = (
  key: SystemEmailKey,
  input: {
    readonly locale: string;
    readonly name: string;
    readonly variables: EmailVariables;
    readonly shopUrl?: string | undefined;
  },
) => Promise<RenderedSystemEmail | null>;

/** The logo, sent inside every mail (its HTML points at it by content id). */
const LOGO = {
  cid: EMAIL_LOGO_CID,
  filename: EMAIL_LOGO_FILENAME,
  contentType: "image/png",
  base64: EMAIL_LOGO_PNG_BASE64,
} as const;

const lazyMailer = (settings: MailSettings, mailer: Mailer | undefined) => {
  let current = mailer;
  return () => {
    current ??= mailerFromEnv(settings, { inlineImages: [LOGO] });
    return current;
  };
};

/** The automatic mail of each account mail (the same names). */
const ACCOUNT_MAIL: Record<MailTemplate, SystemEmailKey> = {
  verify_email: "verify_email",
  reset_password: "reset_password",
  password_changed: "password_changed",
  account_exists: "account_exists",
  sign_in_code: "sign_in_code",
  register_code: "register_code",
  staff_enrol_code: "staff_enrol_code",
  customer_invited: "customer_invited",
  customer_sign_in: "customer_sign_in",
};

/** The identity module's sender: account and sign-in mails. */
export function createMailSender(
  settings: WorkerMailSettings,
  mailer?: Mailer,
  render: RenderSystemEmail = renderSystemEmail,
): MailSender {
  const getMailer = lazyMailer(settings, mailer);
  return async (mail) => {
    const transport = getMailer();
    const rendered = await render(ACCOUNT_MAIL[mail.template], {
      locale: mail.locale,
      name: mail.name,
      variables: { link: mail.url, code: mail.code },
      shopUrl: settings.STOREFRONT_URL,
    });
    if (rendered) await transport.sendRendered({ to: mail.to, ...rendered });
  };
}

/** The automatic mail of each order mail kind (igs-pharma#157). */
const ORDER_MAIL: Record<OrderMailKind, SystemEmailKey> = {
  order_received: "order_received",
  payment_failed: "order_payment_failed",
  stock_short: "order_stock_short",
  ready_for_pickup: "order_ready_for_pickup",
  shipped: "order_shipped",
  refund_initiated: "order_refund_initiated",
  refund_completed: "order_refund_completed",
  recall_notice: "order_recall_notice",
};

/** Only the carrier's https tracking page, without spaces or markup (igs-pharma#202). */
const trackingLink = (url: string | undefined): string | undefined =>
  url && /^https:\/\/[^\s<>"'`]+$/.test(url) && url.length <= 500 ? url : undefined;

/** The orders module's sender (igs-pharma#157). */
export function createOrderMailSender(
  settings: WorkerMailSettings,
  mailer?: Mailer,
  render: RenderSystemEmail = renderSystemEmail,
): OrderMailSender {
  const getMailer = lazyMailer(settings, mailer);
  return async (mail) => {
    const transport = getMailer();
    const cents = mail.amountCents;
    const rendered = await render(ORDER_MAIL[mail.kind], {
      locale: mail.locale,
      name: mail.name,
      variables: {
        reference: mail.reference,
        // a refund mail never goes out without its amount: the renderer refuses it
        amount:
          cents !== undefined && Number.isSafeInteger(cents) && cents > 0
            ? formatEmailAmount(cents, mail.locale)
            : undefined,
        tracking_link: trackingLink(mail.trackingUrl),
      },
      shopUrl: settings.STOREFRONT_URL,
    });
    if (rendered) await transport.sendRendered({ to: mail.to, ...rendered });
  };
}

/** The e-mail centre's sender (igs-pharma#298): the mail is rendered by the module; built lazily. */
export function createEmailSender(settings: MailSettings, mailer?: Mailer): EmailSender {
  const getMailer = lazyMailer(settings, mailer);
  return async (mail) => {
    await getMailer().sendRendered(mail);
  };
}
