"use client";

import { Alert, Badge, Button, EmptyState } from "@igs/ui";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useId, useRef, useState, useTransition } from "react";

import { type FieldIntakeActionState, changeIntake } from "../app/field-intake/actions";
import {
  INTAKE_LOCALE_LABELS,
  INTAKE_PAGE_SIZE,
  INTAKE_STATE_LABELS,
  INTAKE_STATE_ORDER,
  type IntakeLocale,
  type IntakeState,
  sendCountLabel,
} from "./field-intake-labels";
import { identityErrorMessage } from "./identity-labels";
import { useStaffAuth } from "./staff-auth";
import { formatMoment } from "./stock-labels";

/** One intake as the page hands it over (the module's `FieldIntakeItem`). */
export interface IntakeRow {
  readonly id: string;
  readonly email: string | null;
  readonly locale: IntakeLocale;
  readonly note: string | null;
  readonly earlyAccess: boolean;
  readonly state: IntakeState;
  readonly invitedAt: Date;
  readonly expiresAt: Date | null;
  readonly endedAt: Date | null;
  readonly sendCount: number;
  readonly invitedBy: string | null;
}

interface Props {
  readonly items: readonly IntakeRow[];
  readonly counts: Readonly<Record<IntakeState, number>>;
  readonly total: number;
}

function PersonIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5 shrink-0" fill="none">
      <circle cx="10" cy="6.5" r="3.25" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M3.75 17c.6-3.2 3.1-5 6.25-5s5.65 1.8 6.25 5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * The invitations, newest first: a filter by state (with counts), rows that open to their details,
 * and "Show more" in steps of {@link INTAKE_PAGE_SIZE}. Refresh reloads the server's list.
 */
export function FieldIntakeList({ items, counts, total }: Props) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [filter, setFilter] = useState<IntakeState | "all">("all");
  const [shown, setShown] = useState(INTAKE_PAGE_SIZE);
  const id = useId();
  const visible = filter === "all" ? items : items.filter((item) => item.state === filter);

  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id={`${id}-title`} className="font-display text-2xl font-semibold">
          Invitations{" "}
          <span className="text-base font-normal text-[var(--color-text-muted)]">{total}</span>
        </h2>
        <Button
          variant="ghost"
          onClick={() => startRefresh(() => router.refresh())}
          loading={refreshing}
          data-testid="field-intake-refresh"
        >
          Refresh
        </Button>
      </div>
      <fieldset className="flex flex-wrap gap-2" aria-label="Show invitations by state">
        {(["all", ...INTAKE_STATE_ORDER] as const).map((value) => {
          const count = value === "all" ? total : counts[value];
          if (value !== "all" && count === 0) return null;
          const active = filter === value;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setFilter(value);
                setShown(INTAKE_PAGE_SIZE);
              }}
              className={`rounded-full border px-3 py-1 text-sm ${
                active
                  ? "border-[var(--color-primary)] bg-[var(--color-primary-subtle)] text-[var(--color-primary)]"
                  : "border-[var(--color-border)]"
              }`}
            >
              {value === "all" ? "All" : INTAKE_STATE_LABELS[value].label} ({count})
            </button>
          );
        })}
      </fieldset>
      {visible.length === 0 ? (
        <EmptyState
          title={filter === "all" ? "Nobody invited yet" : "None in this state"}
          data-testid="field-intake-empty"
        />
      ) : (
        <ul className="flex flex-col gap-2" data-testid="field-intake-list">
          {visible.slice(0, shown).map((item) => (
            <IntakeItem key={item.id} item={item} />
          ))}
        </ul>
      )}
      {visible.length > INTAKE_PAGE_SIZE ? (
        <div className="flex justify-center">
          {shown < visible.length ? (
            <Button variant="ghost" onClick={() => setShown((n) => n + INTAKE_PAGE_SIZE)}>
              Show more ({visible.length - shown} left)
            </Button>
          ) : (
            <Button variant="ghost" onClick={() => setShown(INTAKE_PAGE_SIZE)}>
              Show less
            </Button>
          )}
        </div>
      ) : null}
      {items.length < total && filter === "all" && shown >= visible.length ? (
        <p className="text-center text-sm text-[var(--color-text-muted)]">
          Showing the newest {items.length} of {total}.
        </p>
      ) : null}
    </section>
  );
}

function IntakeItem({ item }: { readonly item: IntakeRow }) {
  const state = INTAKE_STATE_LABELS[item.state];
  const open = item.state === "invited" || item.state === "expired";
  return (
    <li className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)]">
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3">
          <span
            aria-hidden="true"
            className="text-[var(--color-text-muted)] transition-transform group-open:rotate-90"
          >
            ›
          </span>
          <PersonIcon />
          <span className="min-w-0 flex-1 truncate font-semibold">
            {item.email ?? "Address no longer kept"}
          </span>
          <time
            dateTime={item.invitedAt.toISOString()}
            className="hidden text-sm text-[var(--color-text-muted)] sm:inline"
          >
            {formatMoment(item.invitedAt)}
          </time>
          <Badge variant={state.badge}>{state.label}</Badge>
        </summary>
        <div className="flex flex-col gap-3 border-t border-[var(--color-border)] px-4 py-3 text-sm">
          <p>{state.help}</p>
          <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1">
            <dt className="text-[var(--color-text-muted)]">Language</dt>
            <dd>{INTAKE_LOCALE_LABELS[item.locale]}</dd>
            <dt className="text-[var(--color-text-muted)]">Entered by</dt>
            <dd>{item.invitedBy ?? "A former staff member"}</dd>
            <dt className="text-[var(--color-text-muted)]">Last sent</dt>
            <dd>
              {formatMoment(item.invitedAt)} · {sendCountLabel(item.sendCount)}
            </dd>
            {item.expiresAt && item.state === "invited" ? (
              <>
                <dt className="text-[var(--color-text-muted)]">Expires</dt>
                <dd>{formatMoment(item.expiresAt)}</dd>
              </>
            ) : null}
            {item.endedAt ? (
              <>
                <dt className="text-[var(--color-text-muted)]">{state.label}</dt>
                <dd>{formatMoment(item.endedAt)}</dd>
              </>
            ) : null}
            <dt className="text-[var(--color-text-muted)]">Early access</dt>
            <dd>{item.earlyAccess ? "Yes, before launch" : "No"}</dd>
            <dt className="text-[var(--color-text-muted)]">Note</dt>
            <dd className="break-words">{item.note ?? "None"}</dd>
          </dl>
          {open ? <IntakeActions item={item} /> : null}
        </div>
      </details>
    </li>
  );
}

/** Send again / Cancel for one open invitation, with the same passkey retry as the form. */
function IntakeActions({ item }: { readonly item: IntakeRow }) {
  const auth = useStaffAuth();
  const [state, action, pending] = useActionState(changeIntake, {} as FieldIntakeActionState);
  const form = useRef<HTMLFormElement>(null);
  const [intent, setIntent] = useState<"resend" | "cancel">("resend");
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [submissionId, setSubmissionId] = useState(() => crypto.randomUUID());
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const needsFreshProof = state.error === "identity.fresh_mfa_required";

  useEffect(() => {
    if (state.doneAt) {
      setSubmissionId(crypto.randomUUID());
      setConfirmingCancel(false);
    }
  }, [state.doneAt]);

  async function confirmAndRetry() {
    setConfirmError(null);
    const failed = await auth.confirmPasskey();
    if (failed) {
      setConfirmError(failed);
      return;
    }
    form.current?.requestSubmit();
  }

  return (
    <form ref={form} action={action} className="flex flex-col gap-2">
      {/* the passkey retry repeats the last intent; otherwise the clicked button carries it */}
      {needsFreshProof ? <input type="hidden" name="intent" value={intent} /> : null}
      <input type="hidden" name="intakeId" value={item.id} />
      <input type="hidden" name="locale" value={item.locale} />
      <input type="hidden" name="submissionId" value={submissionId} />
      {state.doneAt && !state.error ? (
        <output className="text-[var(--color-success-text)]">
          {intent === "resend" ? "Sent again." : "Cancelled."}
        </output>
      ) : null}
      {needsFreshProof ? (
        <Alert variant="info" title="Confirm it's you first">
          This invitation also opens the shop before launch: confirm with your passkey to renew it.
        </Alert>
      ) : state.error ? (
        <Alert variant="error" title="Nothing changed">
          {identityErrorMessage(state.error)}
        </Alert>
      ) : null}
      {confirmError ? (
        <Alert variant="error" title="That didn't work">
          {confirmError}
        </Alert>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {needsFreshProof ? (
          <Button type="button" onClick={confirmAndRetry} loading={pending}>
            Confirm with your passkey
          </Button>
        ) : confirmingCancel ? (
          <>
            <span className="self-center">Cancel this invitation? The address is forgotten.</span>
            <Button type="button" variant="ghost" onClick={() => setConfirmingCancel(false)}>
              Keep it
            </Button>
            <Button
              type="submit"
              name="intent"
              value="cancel"
              onClick={() => setIntent("cancel")}
              loading={pending}
            >
              Yes, cancel it
            </Button>
          </>
        ) : (
          <>
            <Button
              type="submit"
              name="intent"
              value="resend"
              onClick={() => setIntent("resend")}
              loading={pending}
            >
              Send again
            </Button>
            <Button type="button" variant="ghost" onClick={() => setConfirmingCancel(true)}>
              Cancel invitation
            </Button>
          </>
        )}
      </div>
    </form>
  );
}
