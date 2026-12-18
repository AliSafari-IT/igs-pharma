import { describe, expect, it, vi } from "vitest";

import { type MailTransport, createMailer, mailerFromEnv } from "./index";

const logo = { cid: "logo@test", filename: "logo.png", contentType: "image/png", base64: "iVBO" };

const transport = () => {
  const sent: Parameters<MailTransport["sendMail"]>[0][] = [];
  const fake: MailTransport = {
    sendMail: vi.fn(async (message) => {
      sent.push(message);
    }),
  };
  return { sent, fake };
};

const mail = { to: "an@example.test", subject: "Hello", text: "Hi", html: "<p>Hi</p>" };

describe("createMailer", () => {
  it("sends the rendered mail from the configured sender to the one address", async () => {
    const { sent, fake } = transport();
    const mailer = createMailer({
      smtpUrl: "smtp://localhost:1025",
      from: "IGS-Pharma <no-reply@example.test>",
      transport: fake,
    });
    await mailer.sendRendered(mail);
    expect(sent).toEqual([{ from: "IGS-Pharma <no-reply@example.test>", ...mail }]);
  });

  it("puts the logo inside the mail only when the HTML points at it", async () => {
    const { sent, fake } = transport();
    const mailer = createMailer({
      smtpUrl: "smtp://x",
      from: "a@b.test",
      inlineImages: [logo],
      transport: fake,
    });
    await mailer.sendRendered({ ...mail, html: '<img src="cid:logo@test">' });
    await mailer.sendRendered(mail);
    expect(sent[0]?.attachments).toEqual([
      {
        filename: "logo.png",
        content: "iVBO",
        encoding: "base64",
        contentType: "image/png",
        cid: "logo@test",
        contentDisposition: "inline",
      },
    ]);
    expect(sent[1]?.attachments).toBeUndefined();
  });

  it("adds a mail's own images (an uploaded logo), each once, only when the HTML shows them", async () => {
    const { sent, fake } = transport();
    const mailer = createMailer({
      smtpUrl: "smtp://x",
      from: "a@b.test",
      inlineImages: [logo],
      transport: fake,
    });
    const own = {
      cid: "logo-1@test",
      filename: "kerst.png",
      contentType: "image/png",
      base64: "AAAA",
    };
    await mailer.sendRendered({
      ...mail,
      html: '<img src="cid:logo-1@test">',
      inlineImages: [own, own, { ...own, cid: "unused@test" }],
    });
    expect(sent[0]?.attachments?.map((a) => a.cid)).toEqual(["logo-1@test"]);
  });

  it("keeps the subject on one line and refuses a mail without one", async () => {
    const { sent, fake } = transport();
    const mailer = createMailer({ smtpUrl: "smtp://x", from: "a@b.test", transport: fake });
    await mailer.sendRendered({ ...mail, subject: "Hello\r\nBcc: c@d.test" });
    expect(sent[0]?.subject).toBe("Hello Bcc: c@d.test");
    await expect(mailer.sendRendered({ ...mail, subject: " \n " })).rejects.toThrow(
      /mail\.subject_missing/,
    );
  });

  it("refuses an address that could carry a second recipient or a header", async () => {
    const { sent, fake } = transport();
    const mailer = createMailer({ smtpUrl: "smtp://x", from: "a@b.test", transport: fake });
    for (const to of ["a@b.test, c@d.test", "a@b.test\r\nBcc: c@d.test", "<a@b.test>", "nobody"]) {
      await expect(mailer.sendRendered({ ...mail, to }), to).rejects.toThrow(
        /mail\.address_invalid/,
      );
    }
    expect(sent).toEqual([]);
  });

  it("lets a transport failure through, so the job fails and is retried", async () => {
    const mailer = createMailer({
      smtpUrl: "smtp://x",
      from: "a@b.test",
      transport: {
        sendMail: async () => {
          throw new Error("connect ECONNREFUSED");
        },
      },
    });
    await expect(mailer.sendRendered(mail)).rejects.toThrow(/ECONNREFUSED/);
  });
});

describe("mailerFromEnv", () => {
  it("fails closed without SMTP_URL or MAIL_FROM", () => {
    expect(() => mailerFromEnv({})).toThrow(/mail\.not_configured/);
    expect(() => mailerFromEnv({ SMTP_URL: "smtp://x" })).toThrow(/mail\.not_configured/);
    expect(() => mailerFromEnv({ MAIL_FROM: "a@b.test" })).toThrow(/mail\.not_configured/);
    expect(() => mailerFromEnv({ SMTP_URL: "smtp://x", MAIL_FROM: "a@b.test" })).not.toThrow();
  });
});
