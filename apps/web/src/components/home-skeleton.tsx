import { Container, Skeleton } from "@igs/ui";

import { ProductCardsSkeleton } from "./listing-skeleton";

interface Props {
  /** The localized "Loading…" (`common.loading`), said once for the whole page part. */
  readonly label: string;
}

/** As many tiles as one row of `CategoryGrid` on a wide screen (two rows on a phone). */
const CATEGORY_TILES = 4;

/** As many cards as the home's "latest products" shows. */
const FEATURED_CARDS = 8;

/**
 * What the home page shows while its categories and latest products load (igs-pharma#104,
 * design-system §10.8; the editorial bands): the same two full-width bands as the real sections,
 * each with its centred heading bar, the category tiles at `CategoryGrid`'s sizes (2/4 columns, a
 * 4:3 panel, the name and the count) and the product cards at `ProductGrid`'s sizes, with the same
 * padding, so nothing jumps when they arrive. The blocks are hidden from screen readers; the one
 * `<output>` says "Loading…" in words. No script, no inline style.
 */
export function HomeSkeleton({ label }: Props) {
  return (
    <div data-testid="home-skeleton">
      <output className="sr-only">{label}</output>
      <div className="bg-[var(--color-bg)] py-12 md:py-16">
        <Container>
          {/* as the band's h2: text-3xl/4xl, centred, mb-8 */}
          <Skeleton className="mx-auto mb-8 h-9 w-64 md:h-10" />
          <ul
            aria-hidden="true"
            className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 lg:grid-cols-4"
          >
            {Array.from({ length: CATEGORY_TILES }, (_, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: identical placeholders, never reordered
              <li key={index} className="flex flex-col items-center gap-3">
                <Skeleton className="aspect-[4/3] w-full rounded-[var(--radius-lg)]" />
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="-mt-2 h-5 w-1/3" />
              </li>
            ))}
          </ul>
        </Container>
      </div>
      <div className="py-12 md:py-16">
        <Container>
          <Skeleton className="mx-auto mb-8 h-9 w-56 md:h-10" />
          <ProductCardsSkeleton cards={FEATURED_CARDS} />
        </Container>
      </div>
    </div>
  );
}
