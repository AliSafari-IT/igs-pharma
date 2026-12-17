"use client";

import {
  EMAIL_LIMITS,
  EMAIL_LOCALES,
  type EmailLocale,
  type EmailLocaleText,
  type EmailTexts,
} from "@igs/config";
import { Alert, Button, Label, Select, Stack, TextField, Textarea, cn } from "@igs/ui";
import { useActionState, useEffect, useRef, useState } from "react";

import { type EmailFormState, saveTemplateAction } from "../app/emails/actions";
import {
  CATEGORY_HINTS,
  CATEGORY_LABELS,
  type EmailCategoryKey,
  LOCALE_NAMES,
  NEW_TEMPLATE_CATEGORIES,
  emailErrorMessage,
  emailFieldMessage,
} from "./email-labels";

interface Props {
  readonly id: string | null;
  readonly systemKey: string | null;
  readonly initial: {
    readonly category: EmailCategoryKey;
    readonly name: string;
    readonly enabled: boolean;
    readonly texts: EmailTexts;
  };
  readonly rev: number;
  /** `messaging.templates.manage`: without it the form is read-only. */
  readonly canEdit: boolean;
  /** `?saved=1` after the first save of a new template (it redirected here). */
  readonly justCreated?: boolean;
}

const filled = (t: EmailLocaleText) => t.subject.trim() !== "" || t.body.trim() !== "";

/**
 * The e-mail editor (igs-pharma#298): name, category, on/off, and per language the subject, inbox
 * preview line, heading, message and button. The whole form travels as one JSON field and the
 * command checks every value again. On the right, the mail as the customer gets it, in the language
 * of the open tab: the texts are posted (debounced) into an iframe that the preview route renders
 * with the same layout the worker sends.
 */
export function EmailTemplateForm({ id, systemKey, initial, rev, canEdit, justCreated }: Props) {
  const [state, action, pending] = useActionState(saveTemplateAction, {} as EmailFormState);
  const [category, setCategory] = useState<EmailCategoryKey>(initial.category);
  const [name, setName] = useState(initial.name);
  const [enabled, setEnabled] = useState(initial.enabled);
  const [texts, setTexts] = useState<EmailTexts>(initial.texts);
  const [tab, setTab] = useState<EmailLocale>("nl");
  const [submissionId, setSubmissionId] = useState(() => crypto.randomUUID());
  const preview = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.done) setSubmissionId(crypto.randomUUID());
  }, [state]);

  const previewPayload = JSON.stringify({ category, locale: tab, texts });
  // re-render the preview a moment after the typing stops
  useEffect(() => {
    const timer = setTimeout(() => {
      // the hidden field already holds `previewPayload`; post it into the iframe
      if (preview.current && previewPayload) preview.current.submit();
    }, 350);
    return () => clearTimeout(timer);
  }, [previewPayload]);

  const setText = (patch: Partial<EmailLocaleText>) =>
    setTexts((t) => ({ ...t, [tab]: { ...t[tab], ...patch } }));
  const issue = (path: string) => emailFieldMessage(state.fields?.[path]);
  const localeHasIssue = (locale: EmailLocale) =>
    Object.keys(state.fields ?? {}).some((path) => path.endsWith(`.${locale}`));
  const isSystem = category === "system";
  const current = texts[tab];
  const optional = tab === "nl" ? "" : " (optional)";

  const payload = JSON.stringify({
    id,
    category,
    name,
    enabled,
    texts,
    expectedRev: rev,
  });

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,36rem)] xl:items-start">
      <form action={action} data-testid="email-template-form" noValidate>
        <Stack gap={6}>
          <input type="hidden" name="payload" value={payload} />
          <input type="hidden" name="submissionId" value={submissionId} />

          <fieldset className="grid gap-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
            <legend className="px-1 font-display text-xl font-semibold">About this e-mail</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Name (only staff see it)"
                required
                maxLength={EMAIL_LIMITS.name}
                value={name}
                onChange={(event) => setName(event.target.value)}
                error={issue("name")}
                data-testid="email-name"
              />
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="email-category">Kind of e-mail</Label>
                <Select
                  id="email-category"
                  value={category}
                  disabled={isSystem}
                  onChange={(event) => setCategory(event.target.value as EmailCategoryKey)}
                  data-testid="email-category"
                >
                  {(isSystem ? (["system"] as const) : NEW_TEMPLATE_CATEGORIES).map((value) => (
                    <option key={value} value={value}>
                      {CATEGORY_LABELS[value]}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <p className="text-sm text-[var(--color-text-subtle)]">{CATEGORY_HINTS[category]}</p>
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(event) => setEnabled(event.target.checked)}
                className="mt-1 size-5"
                data-testid="email-enabled"
              />
              <span>
                <span className="font-semibold">
                  {isSystem ? "Send this e-mail automatically" : "Ready to send"}
                </span>
                <br />
                <span className="text-sm text-[var(--color-text-subtle)]">
                  {isSystem
                    ? systemKey === "welcome"
                      ? "On: every new customer gets it once, right after creating their account. Off: nobody gets it (it is not sent later)."
                      : "Off: nobody gets it."
                    : "Off: it can be edited and tested, but not sent to customers."}
                </span>
              </span>
            </label>
          </fieldset>

          <fieldset className="grid gap-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
            <legend className="px-1 font-display text-xl font-semibold">Words</legend>
            {category === "promotional" || category === "newsletter" ? (
              <Alert variant="info" title="Medicines advertising rules">
                Talk about the shop, its services and its offers. No health claims, and never
                advertise prescription medicines to the public (Belgian rules). A non-prescription
                medicine needs its mandatory notice ("Lees aandachtig de bijsluiter…").
              </Alert>
            ) : null}
            <div
              role="tablist"
              aria-label="Language"
              className="flex flex-wrap gap-1 border-b border-[var(--color-border)]"
            >
              {EMAIL_LOCALES.map((locale) => (
                <button
                  key={locale}
                  type="button"
                  role="tab"
                  aria-selected={tab === locale}
                  onClick={() => setTab(locale)}
                  data-testid={`email-tab-${locale}`}
                  className={cn(
                    "-mb-px inline-flex min-h-[44px] items-center gap-2 rounded-t-[var(--radius-md)] border border-transparent px-4 text-sm font-medium",
                    tab === locale
                      ? "border-[var(--color-border)] border-b-[var(--color-bg)] bg-[var(--color-bg)] text-[var(--color-primary)]"
                      : "text-[var(--color-text-subtle)] hover:text-[var(--color-text)]",
                  )}
                >
                  {LOCALE_NAMES[locale]}
                  <span
                    aria-hidden
                    className={cn(
                      "size-2 rounded-full",
                      localeHasIssue(locale)
                        ? "bg-[var(--color-error-text)]"
                        : filled(texts[locale])
                          ? "bg-[var(--color-success-text,var(--color-primary))]"
                          : "bg-[var(--color-border-strong)]",
                    )}
                  />
                </button>
              ))}
            </div>
            <div role="tabpanel" lang={tab} className="grid gap-4">
              <TextField
                label={`Subject${optional}`}
                required={tab === "nl"}
                maxLength={EMAIL_LIMITS.subject}
                value={current.subject}
                onChange={(event) => setText({ subject: event.target.value })}
                error={issue(`subject.${tab}`)}
                data-testid="email-subject"
              />
              <TextField
                label="Inbox preview line (optional)"
                hint="The grey line an inbox shows after the subject."
                maxLength={EMAIL_LIMITS.preheader}
                value={current.preheader}
                onChange={(event) => setText({ preheader: event.target.value })}
                error={issue(`preheader.${tab}`)}
              />
              <TextField
                label="Heading (optional)"
                maxLength={EMAIL_LIMITS.heading}
                value={current.heading}
                onChange={(event) => setText({ heading: event.target.value })}
                error={issue(`heading.${tab}`)}
              />
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="email-body" required={tab === "nl"}>
                  {`Message${optional}`}
                </Label>
                <Textarea
                  id="email-body"
                  rows={14}
                  maxLength={EMAIL_LIMITS.body}
                  value={current.body}
                  onChange={(event) => setText({ body: event.target.value })}
                  invalid={Boolean(issue(`body.${tab}`))}
                  aria-describedby="email-body-hint"
                  data-testid="email-body"
                  className="font-mono text-sm"
                />
                <p id="email-body-hint" className="text-sm text-[var(--color-text-subtle)]">
                  An empty line starts a new paragraph. A line starting with <code>- </code> becomes
                  a list item with a check mark. <code>**words**</code> are bold,{" "}
                  <code>[label](/nl/search)</code> is a link. <code>{"{{name}}"}</code> is the
                  customer's name.
                </p>
                {issue(`body.${tab}`) ? (
                  <p role="alert" className="text-sm text-[var(--color-error-text)]">
                    {issue(`body.${tab}`)}
                  </p>
                ) : null}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  label="Button text (optional)"
                  maxLength={EMAIL_LIMITS.buttonText}
                  value={current.buttonText}
                  onChange={(event) => setText({ buttonText: event.target.value })}
                  error={issue(`buttonText.${tab}`)}
                />
                <TextField
                  label="Button link"
                  hint="A shop path (/nl/search) or https://…"
                  maxLength={EMAIL_LIMITS.buttonUrl}
                  value={current.buttonUrl}
                  onChange={(event) => setText({ buttonUrl: event.target.value })}
                  error={issue(`buttonUrl.${tab}`)}
                />
              </div>
            </div>
            <p className="text-sm text-[var(--color-text-subtle)]">
              Dutch is required. Each field left empty in another language uses the Dutch one, so a
              customer always gets a complete e-mail.
            </p>
          </fieldset>

          {state.error ? (
            <Alert variant="error" title="That was not saved">
              {emailErrorMessage(state.error)}
            </Alert>
          ) : state.done === "saved" || justCreated ? (
            <Alert variant="success" title="Saved">
              {isSystem
                ? "New customers get this version from now on."
                : "Saved. Send yourself a test, then send it to customers."}
            </Alert>
          ) : null}
          {canEdit ? (
            <div>
              <Button type="submit" loading={pending} data-testid="email-save">
                {id ? "Save" : "Create e-mail"}
              </Button>
            </div>
          ) : (
            <p className="text-sm text-[var(--color-text-subtle)]">
              Only the owner and the titular pharmacist can change e-mails.
            </p>
          )}
        </Stack>
      </form>

      <section aria-label="Preview" className="xl:sticky xl:top-4">
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <h2 className="font-display text-xl font-semibold">Preview · {LOCALE_NAMES[tab]}</h2>
          <span className="text-sm text-[var(--color-text-subtle)]">
            As a customer named Marie sees it
          </span>
        </div>
        <form
          ref={preview}
          method="post"
          action="/api/emails/preview"
          target="email-preview"
          className="hidden"
        >
          <input type="hidden" name="payload" value={previewPayload} />
        </form>
        <iframe
          name="email-preview"
          title={`E-mail preview in ${LOCALE_NAMES[tab]}`}
          sandbox=""
          className="h-[44rem] w-full rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white"
          data-testid="email-preview"
        />
      </section>
    </div>
  );
}
