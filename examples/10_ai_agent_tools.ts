/**
 * AI-agent tools — wrap Sally as typed, JSON-able tool functions.
 *
 * Every call returns a typed object, so exposing Sally to an LLM (Anthropic tool
 * use, OpenAI function calling, MCP) is a handful of thin functions with clear
 * docstrings.
 *
 *     npx tsx examples/10_ai_agent_tools.ts
 */

import { RPC } from "./_shared.js";

import { SallyClient, Base } from "../dist/index.js";

const sally = new SallyClient("base", RPC); // read-only is enough for quoting/screening

/** JSON replacer that renders bigint as a base-10 string. */
function bigintReplacer(_key: string, value: unknown): unknown {
  return typeof value === "bigint" ? value.toString() : value;
}

/** USD display price of an ERC-20 token on Base. */
async function getPrice(token: string): Promise<Record<string, unknown>> {
  const p = await sally.prices.usd(token);
  return { token, usd: p.asFloat };
}

/** Honeypot / buy-sell-tax screen before trading a token. */
async function screenToken(token: string): Promise<Record<string, unknown>> {
  const ti = await sally.prices.tokenInfo(token);
  return {
    buyEstimate: ti.buyEstimate,
    buyResult: ti.buyResult,
    sellEstimate: ti.sellEstimate,
    sellResult: ti.sellResult,
    buySuccess: ti.buySuccess,
    approveSuccess: ti.approveSuccess,
    sellSuccess: ti.sellSuccess,
    is_honeypot: ti.isHoneypot,
    buy_tax_bps: ti.buyTaxBps,
    sell_tax_bps: ti.sellTaxBps,
  };
}

/** Vet a swap (routes compared, simulated, output token screened) — no send. */
async function planSwap(
  tokenIn: string,
  tokenOut: string,
  amountInWei: bigint,
): Promise<Record<string, unknown>> {
  const p = await sally.swap.plan(tokenIn, tokenOut, amountInWei);
  return {
    safe: p.isSafe,
    summary: p.summary(),
    expected_out: p.expectedOut,
    min_out: p.minOut,
    price_impact_bps: p.priceImpactBps,
    block_reasons: p.blockReasons,
    warnings: p.warnings,
  };
}

// Keep `screenToken` referenced so the tool stays exported/usable.
void screenToken;

async function main(): Promise<void> {
  console.log(JSON.stringify(await getPrice(Base.USDC), bigintReplacer, 2));
  console.log(JSON.stringify(await planSwap(Base.WETH, Base.USDC, 10n ** 18n), bigintReplacer, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
