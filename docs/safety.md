# Swap & safety

[← docs index](README.md) · [sally.tools](https://sally.tools) · `support@sally.tools`

The SDK never lets funds move on a route it has not vetted. `swap.execute` runs a
full preflight; `swap.plan` returns the same vetted result **without sending**.

## The execute pipeline

```
1. approve         exact amountIn to the swap proxy (not infinite, by default)
2. enumerate       getBestSwapPath + getBestSwapPathDeep + per-version (v2/v3/v4)
3. integrity-check each route: start == tokenIn, end == tokenOut, hops chain
4. simulate        eth_call the REAL executeHybridSwap → realized amountOut
5. rank            pick the best realized output among valid, non-reverting routes
6. honeypot/tax    probe the OUTPUT token via getTokenInfos (buy→sell round-trip)
7. minOut          from the SIMULATED output × (1 − slippage)
8. send            the one chosen, vetted route
9. balance-delta   assert received balance grew by ≥ minOut  (trust the chain)
```

## Exact output, not an estimate

Most SDKs (and the protocol's own `getBestSwapPath*` views) hand you an
**estimate**: a number computed from a pricing/reserve formula. That estimate
ignores per-pool quirks — fee-on-transfer tokens, Solidly stable curves, V4 hook
side effects, multi-hop rounding — so the amount that actually lands can differ.

Sally doesn't rank or set `minOut` on that estimate. `simulateRoute` `eth_call`s
the **real `executeHybridSwap`** — the exact same payable function a live trade
runs — and returns its `amountOut`. On-chain that value is measured from real
`balanceOf` deltas at every step and is the precise number `safeTransfer`'d to the
caller (`SallysSwapController.executeHybridSwap`). So `plan.simulatedOut` is the
**exact output you would receive executing against current chain state**, not a
projection:

```ts
const quote = await sally.swap.quote(tokenIn, tokenOut, amountIn);
quote.estimatedAmountOut;        // ESTIMATE — getBestSwapPath view (reserve math)

const plan = await sally.swap.plan(tokenIn, tokenOut, amountIn);
plan.simulatedOut;               // EXACT  — realized amountOut from the real execute fn
```

The only gap left is that your tx lands in a *later* block than the simulation, so
state can move between sim and send. Two guards close it: `minOut` is derived from
the exact simulated output minus your slippage, and the post-trade **balance-delta
assertion** re-checks the *actually received* amount against `minOut` after the
receipt. Estimate in → hope; exact simulation in → enforce.

Every step maps to a real guard documented below. Inspect it all up front:

```ts
const plan = await sally.swap.plan(tokenIn, tokenOut, amountIn);
plan.summary();             // human one-liner
plan.isSafe;                // bool
plan.route;                 // chosen SwapPath
plan.simulatedOut;          // realized output from on-chain simulation (or null)
plan.minOut;                // slippage floor actually enforced
plan.priceImpactBps;        // vs marginal price
plan.tokenSafety;           // TokenInfo (honeypot/tax probe of tokenOut)
plan.candidates;            // every route considered + its simulatedOut
plan.warnings;              // non-blocking flags
plan.blockReasons;          // why isSafe is false
```

## Guard rails

| Guard | What it prevents | Default |
|---|---|---|
| **Route integrity** | funds entering a wrong/mismatched pool | always on |
| **On-chain simulation** | broadcasting a route that reverts or underdelivers | on (needs a sender) |
| **minOut from simulation** | accepting less than the realized quote minus slippage | slippage 0.5% |
| **Honeypot block** | swapping into a token you can't sell | on |
| **Transfer-tax thresholds** | high buy/sell tax tokens | warn ≥10%, block ≥50% |
| **Price-impact cap** | thin-liquidity / sandwich-prone trades | warn ≥5%, block ≥15% |
| **Balance-delta assertion** | trusting a quote over the actual received amount | on (ERC-20 out) |
| **Exact-amount approval** | infinite allowance sitting on the proxy | exact by default |
| **Deadline** | a pending tx executing at a stale price | now + 20 min |

These mirror the standards used by Uniswap's interface/SDK and 1inch (route
ranking by realized output, 0.5% default slippage, 15% block impact, honeypot
round-trip detection, balance-delta verification).

## Tuning

```ts
import { SafetyConfig } from "sally-defi-ts-sdk";

const cfg = new SafetyConfig({
  slippageBps: 30,               // 0.3%
  deadlineSecs: 600,             // 10 min
  priceImpactWarnBps: 300,       // 3%
  priceImpactBlockBps: 1000,     // 10%
  taxWarnBps: 500,               // 5%
  taxBlockBps: 3000,             // 30%
  checkIntegrity: true,
  checkHoneypot: true,
  simulate: true,
  balanceDeltaAssert: true,
  unlimitedApproval: false,
  probeValue: 10n ** 16n,        // 0.01 native, size of the honeypot probe
});

const sally = new SallyClient("base", RPC, { privateKey: "0x…", safety: cfg });
// or per call:
await sally.swap.execute(a, b, amount, { config: cfg });
```

## The honeypot probe

`tokenInfo` (a.k.a. `getTokenInfos`) does a real buy→approve→sell round-trip in a
simulated context. It only runs with `tx.origin == 0` and a native probe balance,
so the SDK calls it with `from = 0x0` and a `probeValue`:

```ts
const ti = await sally.swap.tokenInfo(Base.USDC);
ti.isHoneypot;     // buy ok but sell failed
ti.buyTaxBps;      // (buyEstimate − buyResult) / buyEstimate
ti.sellTaxBps;
```

A token whose sell leg reverts → `isHoneypot=true` → `execute` blocks with
`SallySafetyError(reasons=["honeypot"])`.

## Overrides

```ts
// Skip discovery, supply your own route (still integrity-checked + simulated):
const plan = await sally.swap.plan(a, b, amount);
await sally.swap.execute(a, b, amount, { path: plan.route });

// Bypass blocks (NOT recommended):
await sally.swap.execute(a, b, amount, { force: true });
```

`force: true` skips the safety/route blocks but the on-chain `minOut` and the
contract's own guards still protect the trade.
