# Changelog

All notable changes to **sally-defi-ts-sdk** are documented here. Format follows
[Keep a Changelog](https://keepachangelog.com/); versions follow
[SemVer](https://semver.org/).

## [2.0.2] — 2026-06-23

### Docs
- Cleaned up README / CHANGELOG / CONTRIBUTING wording. No code changes.

## [0.3.2] — 2026-06-22

First release. A typed, on-chain TypeScript SDK for the Sally CrossHybrid protocol
(deployment `v2.0.2`), built on [ethers v6](https://docs.ethers.org/v6/).

### Added
- **`SallyClient`** — full client: `prices`, `swap`, `wallet`, `liquidity`, `fees`
  namespaces, `permit2` helper, `token()`, raw contract accessors (`swapContract` /
  `liquidityContract` / `lensContract` / `sidecarContract`).
- **Swap safety pipeline** — `swap.plan` / `swap.execute`: multi-route enumeration
  (best / deep / per-version), on-chain simulation of each candidate, route
  integrity check, output-token honeypot/tax probe, simulation-derived `minOut`,
  and a post-trade balance-delta assertion.
- **Async client** — `AsyncSallyClient` (import from `sally-defi-ts-sdk/aio`);
  candidate routes are quoted and simulated concurrently with `Promise.all`.
- **Signers** — `privateKey`, `mnemonic` (+ `accountIndex`), a pre-built ethers
  `Wallet`/`HDNodeWallet`, or keyless **external-signing** mode (`address: "0x…"`):
  every write can return a vetted, simulated, ABI-decoded **unsigned** transaction.
  `client.preview(fn, args)` → `TxPreview`; `client.decodeCall(fn, args)`;
  `send(fn, args, { buildOnly: true })`; `swap.execute(…, { buildOnly: true })` →
  `SwapBuild`; `token.buildApprove(...)`. `client.canSign` / `client.withAccount`.
- **EIP-2612 permit** — `Token.permit(...)` and `swap.execute({ approval: "permit" })`
  with transparent fallback to `approve` for tokens that reject the standard permit.
- **Permit2 helper** — `Permit2` + `signPermitSingle` for integrations that read
  Permit2 allowances.
- **Private mempool broadcast** — `new SallyClient(..., { privateRpcUrl })` /
  `send(fn, args, { private: true })` with `PrivateRelays`; bounded receipt wait
  surfaces dropped txs.
- **Multichain** — Base + BSC.
- Typed classes for every struct return; `SafetyConfig` guard rails; per-signer
  nonce lock and a configurable gas buffer (`gasMultiplier`).
- **Typed errors** — `SallyError`, `SallyConfigError`, `SallyRouteError`,
  `SallySafetyError`, and `SallyRevert` with a selector-table revert decoder built
  from every Sally ABI (`SallyRevert.name` / `.message` / `.argsDecoded` / `.selector`).

### Notes
- Bundled `deployment.json` (addresses + ABIs only; no salts / deployer / factory
  metadata) is the single source of truth — nothing is hard-coded.
- `minOut` is clamped to ≥ 1 so a tiny output can't disable the slippage guard.
- Supplied-path swaps block (not fall back) when their simulation reverts.
- `LockKind` enum matches on-chain constants (V3=1, V2=2, V4=3).
- Wall-clock deadlines.
- Tax-bps / price-impact-bps math uses half-to-even ("banker's") rounding.
- Raw amounts are `bigint`; humanize via `TokenAmount` / price helpers.
- JavaScript has no synchronous network I/O, so both client trees are async: the
  main tree quotes candidates sequentially; the `aio/` tree quotes them
  concurrently (`Promise.all`).

[2.0.2]: https://github.com/SallyTools/sally-defi-ts-sdk/releases/tag/v2.0.2
[0.3.2]: https://github.com/SallyTools/sally-defi-ts-sdk/releases/tag/v0.3.2
