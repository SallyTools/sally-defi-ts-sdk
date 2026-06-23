# Advanced: async · permit · private mempool · multichain

[← docs index](README.md) · [sally.tools](https://sally.tools) · `support@sally.tools`

## Async client

In TypeScript every SDK call is already async — the main `SallyClient` returns a
`Promise` from every method, so you `await` each one. `AsyncSallyClient`
(`sally-defi-ts-sdk/aio`) mirrors that client but additionally fans out route
quoting and per-candidate simulation **concurrently** (`Promise.all`), so
`plan`/`execute` are faster than the serial path under latency.

```ts
import { AsyncSallyClient } from "sally-defi-ts-sdk/aio";
import { Base } from "sally-defi-ts-sdk";

async function main() {
  const sally = new AsyncSallyClient("base", RPC, { privateKey: "0x…" });
  // concurrent reads
  const [usd, quote, liq] = await Promise.all([
    sally.prices.usd(Base.USDC),
    sally.swap.quote(Base.WETH, Base.USDC, 10n ** 18n),
    sally.prices.usdLiquidity(Base.WETH),
  ]);
  const plan = await sally.swap.plan(Base.WETH, Base.USDC, 10n ** 18n);   // candidates simulated in parallel
  if (plan.isSafe) {
    await sally.swap.execute(Base.WETH, Base.USDC, 10n ** 18n, { slippageBps: 50 });
  }
}

main();
```

Async surface (a focused subset of the main API):
`prices` (full), `swap` (quote/quoteDeep/candidates/plan/simulateRoute/execute/
tokenInfo), `wallet` (full), `fees` (full),
`liquidity` = `addV2`, `addV3`, `claimFeesV3`, `massClaimFees`, `lockV3` plus
reads (`positionsV2/V3/V4`, `poolStateV2/V3`, `locks`, `claimableFees`,
`usdValue`, `isPaused`, `dexCount`, `dexes`). The main `SallyClient` has the complete
surface — every liquidity verb plus the `Permit2` helper. EIP-2612
`approval: "permit"` is main-client-only; the async client degrades it to a plain approve.

## EIP-2612 permit approvals

Authorise the swap proxy with a **signature** instead of a separate approve tx, on
tokens that support EIP-2612:

```ts
const tok = sally.token(Base.USDC);
await tok.supportsPermit();                     // true for USDC; false for WETH9

// one permit tx sets an exact allowance (value is REQUIRED — never infinite by default)
await tok.permit(sally.addresses["swap"], await tok.toRaw("100"));

// or let execute try permit, transparently falling back to approve if the token
// advertises permit but its implementation rejects the standard signature:
await sally.swap.execute(Base.USDC, Base.WETH, 10n ** 8n, { approval: "permit" });
```

`approval` accepts `"approve"` (default, exact-amount), `"permit"`, or `"none"`
(allowance already set).

## Permit2 (advanced)

Sally's controller uses Permit2 internally for the V4 PositionManager pull; user
swaps don't require it. For integrations whose spender reads Permit2 allowances:

```ts
import { Permit2, signPermitSingle } from "sally-defi-ts-sdk";

const p2 = sally.permit2;                                  // canonical 0x0000…78BA3
await p2.allowance(owner, token, spender);                 // [amount, expiration, nonce]
const sig = await signPermitSingle(sally.account, {
  chainId: 8453, token, spender, amount, expiration, nonce, sigDeadline,
});
```

## Private mempool / MEV protection

Broadcast signed txs through a private relay (sandwich-resistant) while confirming
on the public RPC:

```ts
import { PrivateRelays } from "sally-defi-ts-sdk";

const sally = new SallyClient("base", RPC, {
  privateKey: "0x…",
  privateRpcUrl: PrivateRelays.FLASHBOTS_FAST,
});
await sally.swap.execute(Base.WETH, Base.USDC, 10n ** 18n);   // private=true is implied
// or per call:
await sally.swap.execute(a, b, amount, { tx: { private: true } }); // also: private: false to force public
```

Known relays in `PrivateRelays`: `FLASHBOTS_FAST` / `FLASHBOTS` / `MEVBLOCKER`
(Ethereum L1), `BSC_48CLUB` / `BSC_BLOXROUTE` (BSC). Flashbots Protect is L1-only;
Base's sequencer is centralized, so MEV protection matters most on L1 — verify your
chain has a real private relay before relying on it. `send(..., { timeout })` bounds
the receipt wait and raises a clear "not included / dropped" error instead of hanging.

## Multichain (Base + BSC)

```ts
const base = new SallyClient("base", BASE_RPC);
const bsc  = new SallyClient("bsc",  BSC_RPC);      // POA handling applied automatically
```

Same addresses on both chains (CREATE2 vanity). **BSC ships no V4** — the `*V4`
methods and `dexCount(4)` return empty/revert there. Constants live in
`Base` and `Bsc` (exported from `sally-defi-ts-sdk`).
