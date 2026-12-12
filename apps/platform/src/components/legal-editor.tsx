"use client";

import type { PharmacyIdentity } from "@igs/config";
import {
  LEGAL_CHANGE_NOTE_MAX,
  LEGAL_LOCALES,
  LEGAL_PLACEHOLDERS,
  type LegalBodies,
  type LegalDocument,
  type LegalLocale,
  type LegalPlaceholder,
  fillPlaceholders,
  legalTextIssue,
  placeholderValues,
} from "@igs/config";
import { Alert, Button, RichText, Stack, TextField, Textarea } from "@igs/ui";
import { useActionState, useEffect, useRef, useState } from "react";

import { type LegalEditorState, submitLegalEditor } from "../app/settings/legal/actions";
import { LANGUAGE, legalErrorMessage, legalIssueMessage } from "./legal-labels";
import { useStaffAuth } from "./staff-auth";

interface Props {
  readonly document: LegalDocument;
  /** The text the editor opens with (the open draft, or the version a new draft starts from). */
  readonly bodies: LegalBodies;
  readonly changeNote: string;
  /** The open draft's `rev`; 0 starts a new draft. */
  readonly rev: number;
  /** The published text, to mark the languages this draft changes. */
  readonly published: LegalBodies | null;
  /** The pharmacy's details, to fill the placeholders in the preview as the shop will. */
  readonly identity: PharmacyIdentity;
}

/**
 * The legal text editor: the four languages in tabs, the text on the left and the page as the shop
 * will show it on the right, the placeholders a click away. Save keeps a draft (nothing changes in
 * the shop); Publish saves and makes it the version in force, after a passkey check; Delete throws
 * the draft away. Controlled, so the retry after the passkey check repeats exactly what was typed.
 */
export function LegalEditor({ document, bodies, changeNote, rev, published, identity }: Props) {
  const [state, action, pending] = useActionState(submitLegalEditor, {} as LegalEditorState);
  const auth = useStaffAuth();
  const [texts, setTexts] = useState<Record<LegalLocale, string>>({ ...bodies });
  const [note, setNote] = useState(changeNote);
  const [current, setCurrent] = useState<LegalLocale>("nl");
  const [currentRev, setCurrentRev] = useState(rev);
  const [submissionId, setSubmissionId] = useState(() => crypto.randomUUID());
  const [intent, setIntent] = useState<"save" | "publish" | "delete">("save");
  const [saved, setSaved] = useState<Record<LegalLocale, string>>({ ...bodies });
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const publishRetry = useRef<HTMLButtonElement>(null);
  const needsFreshProof = state.error === "identity.fresh_mfa_required";

  // biome-ignore lint/correctness/useExhaustiveDependencies: only when an answer arrives
  useEffect(() => {
    if (state.rev !== undefined) setCurrentRev(state.rev);
    if (state.done === "saved") setSaved({ ...texts });
    // a new id after every answer that changed the draft (a save, or the save before a refused publish)
    if (state.rev !== undefined) setSubmissionId(crypto.randomUUID());
  }, [state]);

  const dirty = LEGAL_LOCALES.some((l) => texts[l] !== saved[l]) || note !== changeNote;

  // a warning before leaving with unsaved changes
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const issueOf = (locale: LegalLocale): string | undefined =>
    state.fields?.[locale] ?? legalTextIssue(texts[locale], { publishing: false });

  function insert(name: LegalPlaceholder) {
    const el = globalThis.document.getElementById(
      `legal-body-${current}`,
    ) as HTMLTextAreaElement | null;
    const token = `{{${name}}}`;
    const value = texts[current];
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    setTexts((t) => ({ ...t, [current]: value.slice(0, start) + token + value.slice(end) }));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  async function confirmAndRetry() {
    setConfirmError(null);
    const failed = await auth.confirmPasskey();
    if (failed) {
      setConfirmError(failed);
      return;
    }
    setIntent("publish");
    form.current?.requestSubmit(publishRetry.current);
  }

  const values = placeholderValues(identity, current);

  return (
    <form ref={form} action={action} data-testid="legal-editor" noValidate>
      <Stack gap={6}>
        <input type="hidden" name="document" value={document} />
        <input type="hidden" name="rev" value={currentRev} />
        <input type="hidden" name="submissionId" value={submissionId} />
        {/* the submitter of the publish retry after the passkey check */}
        <button ref={publishRetry} type="submit" name="intent" value="publish" hidden />

        <div role="tablist" aria-label="Language" className="flex flex-wrap gap-2">
          {LEGAL_LOCALES.map((locale) => {
            const issue = issueOf(locale);
            const changed = published !== null && texts[locale] !== published[locale];
            return (
              <button
                key={locale}
                type="button"
                role="tab"
                id={`legal-tab-${locale}`}
                aria-selected={current === locale}
                aria-controls={`legal-panel-${locale}`}
                onClick={() => setCurrent(locale)}
                className={`min-h-[44px] rounded-[var(--radius-md)] border px-4 text-sm font-semibold ${
                  current === locale
                    ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-[var(--color-on-primary)]"
                    : "border-[var(--color-border)] bg-[var(--color-surface)]"
                }`}
              >
                {LANGUAGE[locale]}
                {issue ? (
                  <span className="ml-2" aria-label="needs a correction">
                    ⚠
                  </span>
                ) : null}
                {!issue && changed ? (
                  <span className="ml-2" aria-label="changed">
                    ●
                  </span>
                ) : null}
                {texts[locale].trim() === "" ? (
                  <span className="ml-2 font-normal">(empty)</span>
                ) : null}
              </button>
            );
          })}
        </div>

        {LEGAL_LOCALES.map((locale) => (
          <div
            key={locale}
            id={`legal-panel-${locale}`}
            role="tabpanel"
            aria-labelledby={`legal-tab-${locale}`}
            hidden={current !== locale}
            lang={locale}
            className="grid gap-6 xl:grid-cols-2"
          >
            <div className="flex flex-col gap-2">
              <label htmlFor={`legal-body-${locale}`} className="font-semibold">
                Text in {LANGUAGE[locale]}
              </label>
              <Textarea
                id={`legal-body-${locale}`}
                name={`body.${locale}`}
                rows={28}
                spellCheck
                className="font-mono text-sm leading-relaxed"
                invalid={Boolean(state.fields?.[locale])}
                value={texts[locale]}
                onChange={(event) => setTexts((t) => ({ ...t, [locale]: event.target.value }))}
              />
              {legalIssueMessage(issueOf(locale)) ? (
                <p className="text-sm font-semibold text-[var(--color-error-text)]">
                  {legalIssueMessage(issueOf(locale))}
                </p>
              ) : null}
            </div>
            <section
              aria-label={`Preview in ${LANGUAGE[locale]}`}
              className="max-h-[48rem] overflow-y-auto rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] p-5"
            >
              <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-subtle)]">
                Preview, as the shop shows it
              </p>
              <RichText
                source={fillPlaceholders(texts[locale], identity, locale)}
                resolveHref={(href) => href}
              />
            </section>
          </div>
        ))}

        <details className="rounded-[var(--radius-md)] border border-[var(--color-border)] p-4">
          <summary className="cursor-pointer font-semibold">Placeholders and formatting</summary>
          <p className="mt-3 text-sm text-[var(--color-text-subtle)]">
            Click a placeholder to insert it where the cursor is. The shop fills it with the value
            from the Pharmacy details page, so a change there reaches every legal text.
          </p>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {(Object.keys(LEGAL_PLACEHOLDERS) as LegalPlaceholder[]).map((name) => (
              <li key={name}>
                <button
                  type="button"
                  onClick={() => insert(name)}
                  className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3 py-1 text-left text-sm hover:bg-[var(--color-surface)]"
                >
                  <code>{`{{${name}}}`}</code>
                  <span className="block text-[var(--color-text-subtle)]">
                    {LEGAL_PLACEHOLDERS[name]}: {values[name]}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <table className="mt-4 text-sm">
            <tbody>
              {[
                ["## Heading", "a section title (shown in the table of contents)"],
                ["### Subheading", "a smaller title"],
                ["A blank line", "starts a new paragraph"],
                ["- item", "a bulleted list; 1. item for a numbered one"],
                ["**bold**", "bold text"],
                ["[text](/legal/privacy)", "a link: a shop page, https://…, mailto:… or tel:…"],
                ["| A | B |", "a table: a header row, a row of | --- |, then the rows"],
              ].map(([syntax, meaning]) => (
                <tr key={syntax}>
                  <td className="py-1 pr-4">
                    <code>{syntax}</code>
                  </td>
                  <td className="py-1 text-[var(--color-text-subtle)]">{meaning}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>

        <TextField
          label="What changed (for the history, optional)"
          name="changeNote"
          maxLength={LEGAL_CHANGE_NOTE_MAX}
          hint="For example: new return address, approved by counsel on 3 March. Staff only; never shown in the shop."
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />

        {needsFreshProof ? (
          <Alert variant="info" title="Confirm it's you first">
            Your draft is saved. To publish, your own passkey must have confirmed it's you in the
            last 10 minutes.
          </Alert>
        ) : state.error ? (
          <Alert variant="error" title="That did not go through">
            {legalErrorMessage(state.error)}
          </Alert>
        ) : state.done === "saved" && !dirty ? (
          <Alert variant="success" title={`Draft saved (version ${state.version})`}>
            Nothing changes in the shop until you publish it.
          </Alert>
        ) : dirty ? (
          <p className="text-sm text-[var(--color-text-subtle)]" data-testid="legal-unsaved">
            You have unsaved changes.
          </p>
        ) : null}
        {confirmError ? (
          <Alert variant="error" title="That didn't work">
            {confirmError}
          </Alert>
        ) : null}

        <div className="flex flex-wrap gap-3">
          {needsFreshProof ? (
            <Button type="button" onClick={confirmAndRetry} loading={pending}>
              Confirm with your passkey and publish
            </Button>
          ) : (
            <>
              <Button
                type="submit"
                name="intent"
                value="save"
                variant="secondary"
                loading={pending && intent === "save"}
                onClick={() => setIntent("save")}
              >
                Save draft
              </Button>
              <Button
                type="submit"
                name="intent"
                value="publish"
                loading={pending && intent === "publish"}
                onClick={(event) => {
                  if (
                    !window.confirm(
                      "Publish this text? The shop shows it at once, in all four languages. The version it replaces is kept in the history and cannot be changed any more.",
                    )
                  ) {
                    event.preventDefault();
                    return;
                  }
                  setIntent("publish");
                }}
              >
                Publish
              </Button>
              {currentRev > 0 ? (
                <Button
                  type="submit"
                  name="intent"
                  value="delete"
                  variant="danger"
                  loading={pending && intent === "delete"}
                  onClick={(event) => {
                    if (!window.confirm("Delete this draft? This cannot be undone.")) {
                      event.preventDefault();
                      return;
                    }
                    setIntent("delete");
                  }}
                >
                  Delete draft
                </Button>
              ) : null}
            </>
          )}
        </div>
      </Stack>
    </form>
  );
}
