# vendor/

Packed artifacts from [AliSafari-IT/asafarim-os](https://github.com/AliSafari-IT/asafarim-os), used until a
registry release exists. Pre-release artifacts, not releases: when the packages are published, the dependencies
switch to the registry versions and these files are removed.

| File | Package | From | sha256 |
|---|---|---|---|
| `asafarim-app-auth-0.5.1.tgz` | `pnpm pack` of `packages/app-auth` (after `pnpm build`) | commit `ffc5cbde392f34b3fe23e6287db68e5c32caa6b4` (branch `feat/497-app-auth-no-touch`, asafarim-os#498, app-auth 0.5.1) | `7fa8c7b2357353ba48fdff2b30de766e12421cffc4e14cfd09e5928a141cb697` |
| `asafarim-smtp-0.1.0.tgz` | `pnpm pack` of `packages/smtp` | commit `4544c7175c5181dc775f284c620f73129880489e` (identical to the tarball asafarim-platform vendors for Testora) | `472f81ce5952da9eb0be17a441239170999ae93d120039b3f3df81033c4072b4` |
| `asafarim-email-templates-0.1.0.tgz` | `pnpm pack` of `packages/email-templates` (after `pnpm build`) | commit `9615e478cecfa23af5abdaf06fee2fcdec4ec440` (branch `feat/email-templates-package`, asafarim-os#512) | `548305df77fc0b6c6633db5dcda1bf9c8b142c6274c8b963f8e939225aaaabd1` |

`@asafarim/app-auth` is the storefront's customer sign-in with `CUSTOMER_AUTH_MODE=app-auth` (`@igs/auth`,
`customer-app-auth.ts`) and the back-office's staff sign-in with `STAFF_AUTH_MODE=app-auth` (`staff-app-auth.ts`, #254). It depends on `@asafarim/smtp` by name, so `pnpm-workspace.yaml` maps that name to its
tarball with an override.

`@asafarim/email-templates` holds the e-mail centre's rules and its one branded layout, shared with the other
ASafariM apps; `@igs/config` (`email.ts`, `email-look.ts`) keeps IGS-Pharma's catalogue and brand on top of it. The
worker lists it too, because its bundle keeps third-party packages external.

If the asafarim-os change is amended before it merges, both files are re-packed from its
merge commit and this table is updated.

Check a file: `sha256sum vendor/*.tgz`.
