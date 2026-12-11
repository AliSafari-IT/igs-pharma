# @igs/module-promo

The webshop's "What's new" promo video (igs-pharma#268): one promo per audience (`storefront` today), kept
on the back-office page **Webshop › What's new**, shown once per version in a modal.

- Tables `promo.promos` (on/off, window, version, shared video, link), `promo.texts` (title, text, button
  label and optional own video per language) and `promo.media` (the uploaded videos).
- Off by default. Turning it on needs the Dutch title and text and a video; any other language falls back to
  Dutch field by field, and its video to the shared one, then Dutch's.
- `getPublicPromo` (public): the live promo in one language. `setPromo`, `bumpPromoVersion`,
  `uploadPromoMedia` need `storefront.promo.manage` (owner, titular pharmacist) and are audited with
  identifiers and flags only, never the texts.
- Videos live in Postgres (`bytea`, 50 MB at most, type sniffed from the bytes) and are read in ranges by the
  storefront's `/api/promo/media/[id]` route; only a live promo's videos are public.
