# Security Policy

## Reporting a vulnerability

Email **security@sally.tools** (or **support@sally.tools**) with details. Please do
**not** open a public issue for security-sensitive reports. We aim to acknowledge
within 72 hours.

## Scope

This SDK is a client for the Sally CrossHybrid protocol. Smart-contract issues in
the deployed contracts are handled separately — contact the same address.

## Handling keys & funds — your responsibilities

- **Never commit private keys.** The SDK reads keys from `privateKey:` or the
  `SALLY_PRIVATE_KEY` env var; `.env` is git-ignored. Keep keys out of source.
- The well-known anvil key in tests/examples (`0xac09…ff80`) is **public and for
  local forks only** — never use it on a live chain.
- Writes simulate before sending and assert the received balance, but **you** are
  responsible for the RPC you trust, the slippage you accept, and reviewing
  `SwapPlan.warnings` / `blockReasons` before calling `execute`.
- `approval` defaults to **exact-amount**, not infinite. Opt into unlimited only
  deliberately (`new SafetyConfig({ unlimitedApproval: true })`).
- For MEV-sensitive trades use `privateRpcUrl:` to route through a private relay.

## Supported versions

The latest minor release receives security fixes.
