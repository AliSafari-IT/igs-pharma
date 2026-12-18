import type { Mailer } from "@igs/mail";
import { describe, expect, it, vi } from "vitest";

import {
  type RenderSystemEmail,
  createMailSender,
  createOrderMailSender,
} from "../src/mail-sender";

const mail = {
  to: "an@example.test",
  name: "An",
  locale: "en",
  template: "verify_email",
  url: "http://localhost:3000/x",
  code: undefined,
} as const;

const rendered = { subject: "S", preheader: "", text: "T", html: "<p>H</p>" };

const fakes = (result: typeof rendered | null = rendered) => {
  const sendRendered = vi.fn(async () => {});
  const render = vi.fn<RenderSystemEmail>(async () => result);
  return { mailer: { sendRendered } as Mailer, sendRendered, render };
};

describe("createMailSender", () => {
  it("renders the account mail with its link and sends it to the one address", async () => {
    const { mailer, sendRendered, render } = fakes();
    const sender = createMailSender({ STOREFRONT_URL: "https://shop.test" }, mailer, render);
    await sender(mail);
    expect(render).toHaveBeenCalledWith("verify_email", {
      locale: "en",
      name: "An",
      variables: { link: "http://localhost:3000/x", code: undefined },
      shopUrl: "https://shop.test",
    });
    expect(sendRendered).toHaveBeenCalledWith({ to: "an@example.test", ...rendered });
  });

  it("passes the code of a sign-in code mail", async () => {
    const { mailer, render } = fakes();
    const sender = createMailSender({}, mailer, render);
    await sender({ ...mail, name: "", template: "sign_in_code", url: undefined, code: "042917" });
    expect(render).toHaveBeenCalledWith("sign_in_code", {
      locale: "en",
      name: "",
      variables: { link: undefined, code: "042917" },
      shopUrl: undefined,
    });
  });

  it("sends nothing for a mail the owner switched off", async () => {
    const { mailer, sendRendered, render } = fakes(null);
    await createMailSender({}, mailer, render)(mail);
    expect(sendRendered).not.toHaveBeenCalled();
  });

  it("without SMTP settings the worker still boots; the first mail fails and is retried", async () => {
    const sender = createMailSender({}, undefined, fakes().render);
    await expect(sender(mail)).rejects.toThrow(/mail\.not_configured/);
  });
});

describe("createOrderMailSender (#157)", () => {
  it("maps each kind to its automatic mail and passes the reference, amount and tracking link", async () => {
    const { mailer, render } = fakes();
    const sender = createOrderMailSender({}, mailer, render);
    const order = {
      to: "an@example.be",
      name: "An",
      reference: "IGS-2026-000123",
      amountCents: undefined,
      trackingUrl: undefined,
    };
    await sender({ ...order, locale: "fr", kind: "refund_initiated", amountCents: 1_250 });
    await sender({ ...order, locale: "nl", kind: "payment_failed" });
    await sender({ ...order, locale: "en", kind: "shipped", trackingUrl: "https://track.test/1" });
    await sender({ ...order, locale: "en", kind: "shipped", trackingUrl: "javascript:alert(1)" });
    expect(render.mock.calls.map(([key, input]) => [key, input.variables])).toEqual([
      [
        "order_refund_initiated",
        { reference: "IGS-2026-000123", amount: "12,50 €", tracking_link: undefined },
      ],
      [
        "order_payment_failed",
        { reference: "IGS-2026-000123", amount: undefined, tracking_link: undefined },
      ],
      [
        "order_shipped",
        {
          reference: "IGS-2026-000123",
          amount: undefined,
          tracking_link: "https://track.test/1",
        },
      ],
      [
        "order_shipped",
        { reference: "IGS-2026-000123", amount: undefined, tracking_link: undefined },
      ],
    ]);
  });
});
