import { Button } from "@igs/ui";
import NextLink from "next/link";
import type { ReactNode } from "react";

import { BrandIcon } from "./brand";

/*
 * The back-office front door for someone who is not signed in. Two audiences: staff, who need the
 * way in (/sign-in) and a word on what the back-office is for, and shoppers who typed the wrong
 * address, who are sent on to the webshop. Server-rendered, no scripts; the drawings are inline SVG
 * coloured and animated by public-home.css (design tokens only, still when the visitor asks for
 * reduced motion). Every drawing is decorative: the text carries the meaning.
 */

interface Props {
  /** The webshop's address (`storefrontUrl()`); without it the page names the shop but links nowhere. */
  readonly webshopUrl: string | undefined;
}

export function PublicHome({ webshopUrl }: Props) {
  return (
    <div className="ph-root">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <span className="flex items-center gap-2 whitespace-nowrap font-display text-xl font-medium text-[var(--color-primary)]">
          <BrandIcon size={36} />
          <span>IGS-Pharma</span>
          <span className="ph-chip hidden sm:inline-block">Back-office</span>
        </span>
        <Button asChild variant="secondary" size="sm">
          <NextLink href="/sign-in" className="whitespace-nowrap">
            Staff sign-in
          </NextLink>
        </Button>
      </header>

      <main>
        <section
          aria-labelledby="ph-hero-title"
          className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-14 pt-6 sm:px-8 md:grid-cols-2 md:pt-12"
        >
          <div className="flex flex-col gap-6">
            <p className="ph-eyebrow">For the IGS-Pharma team</p>
            <h1
              id="ph-hero-title"
              className="font-display text-4xl font-medium leading-tight text-[var(--color-text)] sm:text-5xl"
            >
              The back room of the pharmacy, <span className="ph-underline">behind a passkey</span>.
            </h1>
            <p className="max-w-prose text-lg text-[var(--color-text)]">
              This is where our pharmacists and team prepare orders, keep the catalogue and the
              shelves right, and look after customers. Every change is on record.
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <Button asChild size="lg">
                <NextLink href="/sign-in">
                  <KeyGlyph />
                  Sign in to the back-office
                </NextLink>
              </Button>
            </div>
            <p className="text-sm text-[var(--color-text)]">
              Staff only. You sign in with a passkey on your phone, computer or security key.
            </p>
            <WrongDoor webshopUrl={webshopUrl} />
          </div>
          <div className="ph-hero-art">
            <BackRoomArt />
          </div>
        </section>

        <section aria-labelledby="ph-work-title" className="ph-band">
          <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8">
            <h2
              id="ph-work-title"
              className="font-display text-3xl font-medium text-[var(--color-text)]"
            >
              What the team does here
            </h2>
            <p className="mt-2 max-w-prose text-[var(--color-text-muted)]">
              One place for the daily work behind the webshop. Each person sees the parts their role
              needs.
            </p>
            <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              <WorkCard title="Orders and fulfilment" icon={<ParcelIcon />}>
                Review new orders, pick and pack them, and hand them to the courier or over the
                counter.
              </WorkCard>
              <WorkCard title="Catalogue and prices" icon={<TagIcon />}>
                Keep products, categories and prices right in four languages. A pharmacist approves
                medicine information before it goes live.
              </WorkCard>
              <WorkCard title="Stock and lots" icon={<StockIcon />}>
                Count the shelves, adjust stock with a reason, and follow lots and expiry dates.
              </WorkCard>
              <WorkCard title="Customers and field intake" icon={<PlaneIcon />}>
                Help customers with their accounts, and invite someone at the counter or on the
                phone to create theirs.
              </WorkCard>
              <WorkCard title="Safety and recalls" icon={<ShieldIcon />}>
                Stop a sale, find the lots and orders it touches, and reach the people concerned.
              </WorkCard>
              <WorkCard title="Team, privacy and audit" icon={<ClipboardIcon />}>
                Give colleagues the right roles, answer data requests on time, and see who did what.
              </WorkCard>
            </ul>
          </div>
        </section>

        <section aria-labelledby="ph-trust-title" className="mx-auto max-w-6xl px-5 py-14 sm:px-8">
          <h2
            id="ph-trust-title"
            className="font-display text-3xl font-medium text-[var(--color-text)]"
          >
            Safe by default
          </h2>
          <ul className="mt-6 grid gap-4 md:grid-cols-3">
            <TrustItem title="No passwords to steal">
              Staff sign in with passkeys: nothing to guess, reuse or type into a fake page.
            </TrustItem>
            <TrustItem title="Every change on record">
              Who changed what, and when, goes into an audit trail kept for inspections.
            </TrustItem>
            <TrustItem title="Screens that clear themselves">
              After 30 minutes without activity a tab clears; after 8 hours you sign in again.
            </TrustItem>
          </ul>
        </section>

        <section aria-labelledby="ph-shop-title" className="ph-band">
          <div className="mx-auto grid max-w-6xl items-center gap-8 px-5 py-14 sm:px-8 md:grid-cols-[2fr_3fr]">
            <div className="ph-sign-art">
              <SignpostArt />
            </div>
            <div className="flex flex-col gap-5">
              <h2
                id="ph-shop-title"
                className="font-display text-3xl font-medium text-[var(--color-text)]"
              >
                Looking for the pharmacy, not the back room?
              </h2>
              <p className="max-w-prose text-[var(--color-text-muted)]">
                You have found the staff entrance. Everything for customers (browsing products, your
                basket, your orders and our opening hours) is in the IGS-Pharma webshop.
              </p>
              {webshopUrl ? (
                <div>
                  <Button asChild variant="accent" size="lg">
                    <a href={webshopUrl}>
                      Take me to the webshop
                      <ArrowGlyph />
                    </a>
                  </Button>
                </div>
              ) : null}
            </div>
          </div>
        </section>
      </main>

      <footer className="mx-auto max-w-6xl px-5 py-8 text-sm text-[var(--color-text)] sm:px-8">
        IGS PHARMA SRL · Pharmacie Laaroussi · Staff back-office
      </footer>
    </div>
  );
}

/** A quiet note in the hero for a shopper who came to the wrong door. */
function WrongDoor({ webshopUrl }: Props) {
  return (
    <aside aria-label="Not staff?" className="ph-wrong-door">
      <BagGlyph />
      <p>
        <strong className="font-semibold">Here to shop?</strong> You are one door off.{" "}
        {webshopUrl ? (
          <a className="ph-link" href={webshopUrl}>
            Visit the webshop
          </a>
        ) : (
          "The IGS-Pharma webshop is where you can shop."
        )}
      </p>
    </aside>
  );
}

function WorkCard({
  title,
  icon,
  children,
}: {
  readonly title: string;
  readonly icon: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <li className="ph-card">
      <div className="ph-card-icon">{icon}</div>
      <h3 className="text-lg font-semibold text-[var(--color-text)]">{title}</h3>
      <p className="text-[var(--color-text-muted)]">{children}</p>
    </li>
  );
}

function TrustItem({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <li className="ph-trust">
      <CheckGlyph />
      <div>
        <h3 className="font-semibold text-[var(--color-text)]">{title}</h3>
        <p className="mt-1 text-[var(--color-text-muted)]">{children}</p>
      </div>
    </li>
  );
}

// --- drawings (decorative) ---------------------------------------------------------------------

/** Shelves, the pharmacy cross with a heartbeat, a passkey, and parcels riding a conveyor. */
function BackRoomArt() {
  return (
    <svg viewBox="0 0 520 420" className="ph-svg" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id="ph-hero-clip">
          <rect x="10" y="10" width="500" height="400" rx="28" />
        </clipPath>
      </defs>
      <rect x="10" y="10" width="500" height="400" rx="28" className="ph-panel" />
      <g clipPath="url(#ph-hero-clip)">
        {/* shelves */}
        <rect x="40" y="56" width="8" height="270" rx="3" className="ph-f-secondary" />
        <rect x="200" y="56" width="8" height="270" rx="3" className="ph-f-secondary" />
        <rect x="36" y="150" width="176" height="9" rx="3" className="ph-f-muted" />
        <rect x="36" y="250" width="176" height="9" rx="3" className="ph-f-muted" />
        <g className="ph-bob">
          <rect x="58" y="110" width="46" height="40" rx="5" className="ph-box" />
          <rect x="77" y="118" width="8" height="24" rx="2" className="ph-f-primary" />
          <rect x="69" y="126" width="24" height="8" rx="2" className="ph-f-primary" />
        </g>
        <rect x="114" y="100" width="28" height="50" rx="9" className="ph-bottle" />
        <rect x="118" y="90" width="20" height="12" rx="3" className="ph-f-accent" />
        <rect x="152" y="118" width="38" height="32" rx="7" className="ph-jar" />
        <rect x="58" y="204" width="62" height="46" rx="5" className="ph-box" />
        <rect x="66" y="216" width="30" height="5" rx="2" className="ph-f-muted" />
        <rect x="66" y="227" width="44" height="5" rx="2" className="ph-f-muted" />
        <g className="ph-bob ph-delay-2">
          <rect x="128" y="214" width="30" height="36" rx="5" className="ph-box" />
        </g>
        <rect x="166" y="196" width="24" height="54" rx="10" className="ph-bottle" />
        <rect x="169" y="186" width="18" height="12" rx="3" className="ph-f-accent" />

        {/* the cross, with a breathing halo and a heartbeat beneath */}
        <circle cx="340" cy="150" r="74" className="ph-halo" />
        <circle cx="340" cy="150" r="56" className="ph-disc" />
        <rect x="327" y="112" width="26" height="76" rx="7" className="ph-f-primary" />
        <rect x="302" y="137" width="76" height="26" rx="7" className="ph-f-primary" />
        <path
          d="M250 252 h46 l10 -24 l14 48 l12 -34 l8 10 h96"
          className="ph-heartbeat"
          pathLength="100"
        />

        {/* passkey */}
        <g className="ph-key">
          <circle cx="452" cy="66" r="30" className="ph-f-primary" />
          <circle cx="443" cy="66" r="8" className="ph-key-cut" />
          <path d="M451 66 h18 m-6 0 v8 m-6 -8 v6" className="ph-key-cut" />
        </g>
        <path d="M398 36 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3z" className="ph-sparkle" />
        <path d="M262 70 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" className="ph-sparkle ph-delay-2" />
        <path d="M480 200 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" className="ph-sparkle ph-delay-3" />

        {/* conveyor and parcels */}
        <rect x="0" y="366" width="520" height="16" rx="8" className="ph-belt" />
        <line x1="0" y1="374" x2="520" y2="374" className="ph-belt-marks" />
        <g className="ph-ride">
          <Parcel />
        </g>
        <g className="ph-ride ph-ride-2">
          <Parcel />
        </g>
        <g className="ph-ride ph-ride-3">
          <Parcel small />
        </g>
      </g>
    </svg>
  );
}

function Parcel({ small = false }: { readonly small?: boolean }) {
  const w = small ? 34 : 48;
  const h = small ? 26 : 36;
  return (
    <g>
      <rect x="0" y={366 - h} width={w} height={h} rx="4" className="ph-parcel" />
      <rect x={w / 2 - 4} y={366 - h} width="8" height={h} className="ph-f-accent" />
    </g>
  );
}

/** A signpost: the webshop board swings towards the shop; a shopping bag hops that way. */
function SignpostArt() {
  return (
    <svg viewBox="0 0 320 250" className="ph-svg" aria-hidden="true" focusable="false">
      <ellipse cx="160" cy="226" rx="140" ry="16" className="ph-f-surface2" />
      <line x1="40" y1="222" x2="300" y2="222" className="ph-trail" />
      <rect x="150" y="36" width="12" height="190" rx="4" className="ph-f-strong" />
      <circle cx="156" cy="34" r="9" className="ph-f-accent" />
      <g className="ph-sway">
        <path d="M162 56 h104 l24 22 l-24 22 h-104 z" className="ph-f-primary" />
        <text x="214" y="84" textAnchor="middle" className="ph-sign-on-primary">
          WEBSHOP
        </text>
      </g>
      <path d="M150 116 h-96 l-20 18 l20 18 h96 z" className="ph-board-quiet" />
      <text x="100" y="139" textAnchor="middle" className="ph-sign-quiet">
        STAFF
      </text>
      <g className="ph-hop">
        <path d="M238 186 a9 9 0 0 1 18 0" className="ph-bag-handle" />
        <rect x="230" y="184" width="34" height="34" rx="6" className="ph-f-accent" />
        <rect x="243" y="196" width="8" height="12" rx="2" className="ph-f-bg" />
      </g>
    </svg>
  );
}

function IconFrame({ children }: { readonly children: ReactNode }) {
  return (
    <svg viewBox="0 0 64 64" className="ph-icon" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

function ParcelIcon() {
  return (
    <IconFrame>
      <rect x="12" y="28" width="40" height="26" rx="3" className="ph-parcel" />
      <g className="ph-lid">
        <rect x="9" y="20" width="46" height="10" rx="3" className="ph-parcel" />
      </g>
      <circle cx="49" cy="15" r="10" className="ph-f-success" />
      <path d="M44 15 l4 4 l6 -8" className="ph-tick" pathLength="100" />
    </IconFrame>
  );
}

function TagIcon() {
  return (
    <IconFrame>
      <path d="M8 6 L22 22" className="ph-string" />
      <g className="ph-swing">
        <path
          d="M16 16 h20 l18 18 a3 3 0 0 1 0 4 l-16 16 a3 3 0 0 1 -4 0 l-18 -18 v-20 z"
          className="ph-tag"
        />
        <circle cx="23" cy="23" r="3.5" className="ph-hole" />
        <rect
          x="30"
          y="34"
          width="14"
          height="4"
          rx="2"
          transform="rotate(45 37 36)"
          className="ph-f-primary"
        />
      </g>
    </IconFrame>
  );
}

function StockIcon() {
  return (
    <IconFrame>
      <line x1="8" y1="54" x2="56" y2="54" className="ph-axis" />
      <rect x="13" y="30" width="10" height="24" rx="2" className="ph-f-primary ph-grow" />
      <rect
        x="27"
        y="18"
        width="10"
        height="36"
        rx="2"
        className="ph-f-secondary ph-grow ph-delay-1"
      />
      <rect
        x="41"
        y="26"
        width="10"
        height="28"
        rx="2"
        className="ph-f-accent ph-grow ph-delay-2"
      />
    </IconFrame>
  );
}

function PlaneIcon() {
  return (
    <IconFrame>
      <path d="M6 54 q14 -4 20 -16" className="ph-plane-trail" />
      <g className="ph-glide">
        <path d="M12 34 L56 12 L44 52 L32 40 Z" className="ph-plane" />
        <path d="M56 12 L32 40 L30 50" className="ph-plane-fold" />
      </g>
    </IconFrame>
  );
}

function ShieldIcon() {
  return (
    <IconFrame>
      <circle cx="32" cy="32" r="22" className="ph-ping" />
      <path
        d="M32 8 L52 16 v14 c0 13 -9 22 -20 26 c-11 -4 -20 -13 -20 -26 v-14 z"
        className="ph-shield"
      />
      <rect
        x="22"
        y="27"
        width="20"
        height="10"
        rx="5"
        transform="rotate(-35 32 32)"
        className="ph-f-accent"
      />
    </IconFrame>
  );
}

function ClipboardIcon() {
  return (
    <IconFrame>
      <rect x="13" y="12" width="38" height="46" rx="5" className="ph-board" />
      <rect x="24" y="7" width="16" height="9" rx="3" className="ph-f-primary" />
      {[24, 35, 46].map((y, index) => (
        <g key={y}>
          <path
            d={`M19 ${y} l3 3 l5 -6`}
            className={`ph-tick ph-tick-dark ph-delay-${index + 1}`}
            pathLength="100"
          />
          <rect x="31" y={y - 1} width="14" height="4" rx="2" className="ph-f-muted" />
        </g>
      ))}
    </IconFrame>
  );
}

function KeyGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="ph-glyph" aria-hidden="true" focusable="false">
      <circle cx="8" cy="12" r="4" />
      <path d="M12 12 h9 m-3 0 v4 m-3 -4 v3" />
    </svg>
  );
}

function ArrowGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="ph-glyph ph-nudge" aria-hidden="true" focusable="false">
      <path d="M4 12 h15 m-6 -6 l6 6 l-6 6" />
    </svg>
  );
}

function BagGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="ph-glyph ph-glyph-lg" aria-hidden="true" focusable="false">
      <path d="M5 8 h14 l-1 12 h-12 z M9 8 v-2 a3 3 0 0 1 6 0 v2" />
    </svg>
  );
}

function CheckGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="ph-check" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="11" />
      <path d="M7 12.5 l3.2 3.2 l6.8 -7.2" />
    </svg>
  );
}
