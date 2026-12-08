# vendor/

Packed artifacts from [AliSafari-IT/asafarim-os](https://github.com/AliSafari-IT/asafarim-os), used until a
registry release exists. Pre-release artifacts, not releases: when the packages are published, the dependencies
switch to the registry versions and these files are removed.

| File | Package | From | sha256 |
|---|---|---|---|
| `asafarim-app-auth-0.4.0.tgz` | `pnpm pack` of `packages/app-auth` | commit `4544c7175c5181dc775f284c620f73129880489e` (branch `claude/intelligent-mayer-omdk6d`, app-auth 0.4.0) | `caf3a7da4bf117e10b38caacf674ab9ba186ba9516f496f7bb8bd440ae61050d` |
| `asafarim-smtp-0.1.0.tgz` | `pnpm pack` of `packages/smtp` | the same commit (identical to the tarball asafarim-platform vendors for Testora) | `472f81ce5952da9eb0be17a441239170999ae93d120039b3f3df81033c4072b4` |

`@asafarim/app-auth` is the storefront's customer sign-in with `CUSTOMER_AUTH_MODE=app-auth` (`@igs/auth`,
`customer-app-auth.ts`). It depends on `@asafarim/smtp` by name, so `pnpm-workspace.yaml` maps that name to its
tarball with an override. If the asafarim-os change is amended before it merges, both files are re-packed from its
merge commit and this table is updated.

Check a file: `sha256sum vendor/*.tgz`.
