# Contributing to sally-defi-ts-sdk

Thanks for helping improve the Sally TypeScript SDK.

## Dev setup

```bash
git clone https://github.com/SallyTools/sally-defi-ts-sdk.git
cd sally-defi-ts-sdk
npm install                  # installs runtime + dev deps
npm run build                # tsc -> dist/ (+ copies deployment.json)
```

## Run checks

```bash
npm run typecheck            # tsc --noEmit (strict)
npm test                     # offline vitest unit tests (no network)
```

### Fork (integration) testing

The unit suite is fully offline. To exercise reads/writes against live state, run a
local [anvil](https://book.getfoundry.sh/anvil/) fork of Base (and/or BSC) and point
the SDK at it:

```bash
anvil --fork-url $BASE_RPC --port 8547 --chain-id 8453 &
SALLY_RPC_URL=http://127.0.0.1:8547 node your-script.js
```

No live broadcasts — every write hits a fork only. The well-known anvil key
(`0xac09…ff80`) is **public, for local forks only** — never use it on a live chain.

## Guidelines

- **Single source of truth.** Addresses and ABIs come only from
  `src/data/deployment.json`. Never hard-code an address.
- **Keep sync and async in step.** Changes to `modules/*` should be mirrored in
  `aio/modules/*` where applicable.
- **Safety first.** Don't weaken the swap guards (integrity check, simulation,
  honeypot probe, `minOut`, balance-delta). Add tests for new behavior.
- **Style.** `tsc --strict` clean, explicit types on public methods, concise doc
  comments matching the surrounding code. Public methods get a one-line comment
  naming the underlying contract call. Raw amounts are `bigint`.
- Conventional-ish commit messages; one logical change per PR.

## Reporting bugs / security

Open an issue for bugs. For security, see [SECURITY.md](SECURITY.md) — do not file
public issues for vulnerabilities.
