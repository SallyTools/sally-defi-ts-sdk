# Publishing to npm

`npm install sally-defi-ts-sdk` is served from the npm registry. Two ways to release.

## A) Automated (recommended) — GitHub Release → npm

`.github/workflows/publish.yml` builds, type-checks, tests and publishes on every
published GitHub Release. It publishes with **npm provenance** (`--provenance`) via
the workflow's OIDC identity, so consumers can verify the package was built from
this repo.

One-time setup (after the repo exists):
1. Create an **npm automation token** (or use a Trusted Publisher / granular token)
   with publish rights to the `sally-defi-ts-sdk` package, and add it as the repo
   secret `NPM_TOKEN`.
2. Cut a release: bump `version` in `package.json`, tag `vX.Y.Z`, publish a GitHub
   Release. The workflow does the rest.

## B) Manual first upload (claims the name)

```bash
npm install
npm run build
npm publish --access public            # uploads to npmjs.com (needs `npm login`)
```

`npm publish` runs `prepublishOnly` (build) automatically; only `dist/`, `src/`,
`README.md` and `LICENSE` are shipped (see the `files` field in `package.json`).

## Versioning

`version` lives in `package.json` and is exported as `__version__`. Keep it in
lockstep with the Python SDK release it mirrors. Bump for every release (SemVer),
add a `CHANGELOG.md` entry.

## Pre-release checklist

- [ ] `npm run typecheck` clean
- [ ] `npm test` green
- [ ] `npm run build` succeeds and `dist/data/deployment.json` is present
- [ ] `npm pack --dry-run` ships only `dist/`, `src/`, `README.md`, `LICENSE` (no secrets)
- [ ] `CHANGELOG.md` updated, version bumped in `package.json`
