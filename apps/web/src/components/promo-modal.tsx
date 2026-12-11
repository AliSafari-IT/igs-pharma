"use client";

import { shouldShowPromo } from "@igs/config";
import { type KeyboardEvent as ReactKeyboardEvent, useEffect, useRef, useState } from "react";

import { PROMO_SEEN_KEY } from "../lib/promo-area";

interface Props {
  readonly promo: {
    readonly version: number;
    readonly title: string;
    readonly text: string;
    readonly button: { readonly label: string; readonly href: string } | null;
    readonly videoSrc: string;
  };
  readonly locale: string;
  readonly labels: {
    readonly close: string;
    readonly soundOn: string;
    readonly soundOff: string;
  };
}

const FOCUSABLE =
  'button:not([disabled]), a[href], video[controls], [tabindex]:not([tabindex="-1"])';

/** Tab on the last control goes to the first, Shift+Tab on the first to the last. */
function trapTab(event: ReactKeyboardEvent<HTMLDialogElement>) {
  if (event.key !== "Tab") return;
  const items = [...event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)];
  const first = items[0];
  const last = items[items.length - 1];
  if (!first || !last) return;
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function remember(version: number) {
  try {
    window.localStorage.setItem(PROMO_SEEN_KEY, String(version));
  } catch {
    // storage blocked (private mode): it may show again on the next visit, never an error
  }
}

/**
 * The "What's new" modal (igs-pharma#268): a native modal `<dialog>`, so the browser provides the
 * focus trap, the inert page behind it, Escape and the return of focus. Shown once per version: the
 * seen version lives in this browser's localStorage (a number, no personal data), set when it is
 * closed (X, Escape, the backdrop) or its button is used. The video plays muted by itself unless the
 * visitor prefers reduced motion; the sound button and the player's own controls stay.
 */
export function PromoModal({ promo, locale, labels }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    let seen: string | null = null;
    try {
      seen = window.localStorage.getItem(PROMO_SEEN_KEY);
    } catch {
      // unreadable storage counts as never seen
    }
    const element = dialog.current;
    if (!element || !shouldShowPromo(promo.version, seen) || element.open) return;
    element.showModal();
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      void video.current?.play().catch(() => undefined);
    }
  }, [promo.version]);

  /** Every way out (X, backdrop, Escape, the button) ends here: remember, then silence the video. */
  function stopVideo() {
    const element = video.current;
    if (!element) return;
    element.pause();
    element.muted = true;
    setMuted(true);
  }

  function close() {
    remember(promo.version);
    dialog.current?.close();
  }

  return (
    <dialog
      ref={dialog}
      lang={locale}
      aria-labelledby="promo-title"
      aria-describedby={promo.text ? "promo-text" : undefined}
      data-testid="promo-modal"
      // Escape closes the dialog natively (`cancel`, then `close`): that must count as seen too, at once
      onCancel={() => {
        remember(promo.version);
        stopVideo();
      }}
      onClose={() => {
        remember(promo.version);
        stopVideo();
      }}
      // a strict focus trap: Tab wraps inside the dialog instead of reaching the browser's own controls
      onKeyDown={trapTab}
      // a click on the backdrop lands on the dialog itself, never on its content
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      className="m-auto max-h-[calc(100dvh-1rem)] w-[min(32rem,calc(100vw-1rem))] overflow-y-auto rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-0 text-[var(--color-text)] shadow-[var(--shadow-pop)] backdrop:bg-[var(--color-text)]/60"
    >
      <button
        type="button"
        onClick={close}
        aria-label={labels.close}
        data-testid="promo-close"
        className="absolute right-2 top-2 z-10 inline-flex size-11 items-center justify-center rounded-full bg-[var(--color-bg)] text-[var(--color-text)] shadow-[var(--shadow-card)] hover:bg-[var(--color-surface-2)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
      <div className="relative bg-[var(--color-text)]">
        <video
          ref={video}
          src={promo.videoSrc}
          muted={muted}
          controls
          playsInline
          loop
          preload="metadata"
          data-testid="promo-video"
          className="aspect-video w-full"
        />
        <button
          type="button"
          onClick={() => {
            const next = !muted;
            setMuted(next);
            if (video.current) video.current.muted = next;
          }}
          aria-pressed={!muted}
          data-testid="promo-sound"
          className="absolute left-2 top-2 inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--color-bg)] px-3 text-sm font-medium text-[var(--color-text)] shadow-[var(--shadow-card)] hover:bg-[var(--color-surface-2)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
        >
          {muted ? labels.soundOn : labels.soundOff}
        </button>
      </div>
      <div className="grid gap-3 p-5">
        <h2
          id="promo-title"
          className="font-display text-2xl font-medium text-[var(--color-primary)]"
        >
          {promo.title}
        </h2>
        {promo.text ? (
          <p id="promo-text" className="text-[var(--color-text-subtle)]">
            {promo.text}
          </p>
        ) : null}
        {promo.button ? (
          <a
            href={promo.button.href}
            onClick={() => {
              remember(promo.version);
              stopVideo();
            }}
            data-testid="promo-button"
            {...(promo.button.href.startsWith("https://") ? { rel: "noopener noreferrer" } : {})}
            className="inline-flex min-h-11 w-fit items-center rounded-full bg-[var(--color-primary)] px-5 text-sm font-semibold text-[var(--color-on-primary)] no-underline hover:bg-[var(--color-primary-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
          >
            {promo.button.label}
          </a>
        ) : null}
      </div>
    </dialog>
  );
}
