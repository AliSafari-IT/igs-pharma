"use client";

import { Alert, Badge, Button, EmptyState } from "@igs/ui";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useId, useRef, useState, useTransition } from "react";

import { type FieldIntakeActionState, changeIntake } from "../app/field-intake/actions";
import {
  INTAKE_LOCALE_LABELS,
  INTAKE_PAGE_LIMIT,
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
  /** The state shown (from the URL); the server already filtered `items` by it. */
  readonly filter: IntakeState | "all";
  /** How many the server was asked for: "Show more" asks for more of the same state. */
  readonly limit: number;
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
 * The invitations, newest first: a filter by state (with counts, a link: the server filters before it
 * limits, so an old open invitation is always reachable), rows that open to their details, and "Show
 * more" asking the server for {@link INTAKE_PAGE_LIMIT} more of the same state. Refresh reloads it.
 */
export function FieldIntakeList({ items, counts, total, filter, limit }: Props) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const id = useId();
  const inState = filter === "all" ? total : counts[filter];
  const href = (state: IntakeState | "all", n: number) => {
    const params = new URLSearchParams();
    if (state !== "all") params.set("state", state);
    if (n > INTAKE_PAGE_LIMIT) params.set("limit", String(n));
    const query = params.toString();
    return query ? `/field-intake?${query}` : "/field-intake";
  };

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
      <nav className="flex flex-wrap gap-2" aria-label="Show invitations by state">
        {(["all", ...INTAKE_STATE_ORDER] as const).map((value) => {
          const count = value === "all" ? total : counts[value];
          if (value !== "all" && count === 0 && filter !== value) return null;
          const active = filter === value;
          return (
            <Link
              key={value}
              href={href(value, INTAKE_PAGE_LIMIT)}
              aria-current={active ? "page" : undefined}
              scroll={false}
              className={`rounded-full border px-3 py-1 text-sm ${
                active
                  ? "border-[var(--color-primary)] bg-[var(--color-primary-subtle)] text-[var(--color-primary)]"
                  : "border-[var(--color-border)]"
              }`}
            >
              {value === "all" ? "All" : INTAKE_STATE_LABELS[value].label} ({count})
            </Link>
          );
        })}
      </nav>
      {items.length === 0 ? (
        <EmptyState
          title={filter === "all" ? "Nobody invited yet" : "None in this state"}
          data-testid="field-intake-empty"
        />
      ) : (
        <ul className="flex flex-col gap-2" data-testid="field-intake-list">
          {items.map((item) => (
            <IntakeItem key={item.id} item={item} />
          ))}
        </ul>
      )}
      {items.length < inState ? (
        <div className="flex flex-col items-center gap-1">
          <Button asChild variant="ghost">
            <Link href={href(filter, limit + INTAKE_PAGE_LIMIT)} scroll={false}>
              Show more ({inState - items.length} left)
            </Link>
          </Button>
          <p className="text-sm text-[var(--color-text-muted)]">
            Showing the newest {items.length} of {inState}.
          </p>
        </div>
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

  // the passkey prompt runs before the server action, so `pending` cannot cover it: one at a time
  const confirmingRef = useRef(false);
  const [confirming, setConfirming] = useState(false);
  async function confirmAndRetry() {
    if (confirmingRef.current) return;
    confirmingRef.current = true;
    setConfirming(true);
    setConfirmError(null);
    try {
      const failed = await auth.confirmPasskey();
      if (failed) {
        setConfirmError(failed);
        return;
      }
      form.current?.requestSubmit();
    } finally {
      confirmingRef.current = false;
      setConfirming(false);
    }
  }

  return (
    <form ref={form} action={action} className="flex flex-col gap-2">
      {/* the passkey retry repeats the last intent; otherwise the clicked button carries it */}
      {needsFreshProof ? <input type="hidden" name="intent" value={intent} /> : null}
      <input type="hidden" name="intakeId" value={item.id} />
      <input type="hidden" name="locale" value={item.locale} />
      <input type="hidden" name="earlyAccess" value={item.earlyAccess ? "1" : "0"} />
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
          <Button type="button" onClick={confirmAndRetry} loading={pending || confirming}>
            Confirm with your passkey
          </Button>
        ) : confirmingCancel ? (
          <>
            <span className="self-center">
              Cancel this invitation? The address is forgotten, and a mail not sent yet is not sent
              (one already sent cannot be taken back).
            </span>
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
