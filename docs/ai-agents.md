# AI agents

[← docs index](README.md) · [sally.tools](https://sally.tools) · `support@sally.tools`

The SDK is built to be driven by LLMs: no hidden global state, every call returns
a typed object with a clear docstring, and writes are gated behind explicit
safety guards. That makes wrapping Sally as tool-calling functions a few lines.

## Why it's agent-friendly

* **Structured returns.** `SwapPlan`, `TokenInfo`, `V3Position`, … are typed
  objects → spreading their fields gives clean JSON for tool results. (Their
  `bigint` fields need stringifying for `JSON.stringify` — see the replacer below.)
* **No surprise broadcasts.** `plan()` previews; `execute()` simulates and asserts.
  An agent can call `plan`, show the user `plan.summary()`, and only then `execute`.
* **Self-describing errors.** `SallyRevert.name`, `SallySafetyError.reasons` are
  machine-readable, so an agent can react (raise slippage, pick another token).

## Minimal tool set

```ts
import { SallyClient, Base } from "sally-defi-ts-sdk";

const sally = new SallyClient("base", RPC);   // read-only for quoting/screening

/** JSON replacer that renders bigint as a base-10 string. */
function bigintReplacer(_key: string, value: unknown): unknown {
  return typeof value === "bigint" ? value.toString() : value;
}

/** USD display price of an ERC-20 token on Base. */
async function getPrice(token: string): Promise<Record<string, unknown>> {
  const p = await sally.prices.usd(token);
  return { token, usd: p.asFloat };
}

/** Best route + estimated output for a swap. */
async function quoteSwap(tokenIn: string, tokenOut: string, amountInWei: bigint): Promise<Record<string, unknown>> {
  const q = await sally.swap.quote(tokenIn, tokenOut, amountInWei);
  return { steps: q.stepCount, estimatedOut: q.estimatedAmountOut };
}

/** Honeypot / buy-sell-tax screen of a token before trading it. */
async function screenToken(token: string): Promise<Record<string, unknown>> {
  const ti = await sally.prices.tokenInfo(token);
  return {
    isHoneypot: ti.isHoneypot,
    buyTaxBps: ti.buyTaxBps,
    sellTaxBps: ti.sellTaxBps,
  };
}

/** Vet a swap (routes compared, simulated, output token screened) — no send. */
async function planSwap(tokenIn: string, tokenOut: string, amountInWei: bigint): Promise<Record<string, unknown>> {
  const p = await sally.swap.plan(tokenIn, tokenOut, amountInWei);
  return {
    safe: p.isSafe, summary: p.summary(),
    minOut: p.minOut, priceImpactBps: p.priceImpactBps,
    blockReasons: p.blockReasons, warnings: p.warnings,
  };
}
```

Register these with any framework (Anthropic tool use, OpenAI function calling,
MCP); use `JSON.stringify(result, bigintReplacer)` so the `bigint` fields serialize.
A signing client (`{ privateKey: … }`) adds `executeSwap`, `addLiquidity`, etc. the
same way.

See [`examples/10_ai_agent_tools.ts`](../examples/10_ai_agent_tools.ts) for a runnable version.

## Recommended agent flow

```
screenToken(tokenOut)  →  if honeypot: refuse
planSwap(...)          →  show summary + blockReasons/warnings to the user
executeSwap(...)       →  only after confirmation; balance-delta verified on-chain
```
