/**
 * Pricing — display vs execution price, spot, USD liquidity. Read-only.
 *
 *     npx tsx examples/01_prices.ts
 */

import { RPC } from "./_shared.js";

import { SallyClient, Base } from "../dist/index.js";

/** `{n:,.Nf}` — thousands-separated, fixed N decimals. */
function fmt(n: number, decimals: number): string {
  return n.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

async function main(): Promise<void> {
  const sally = new SallyClient("base", RPC);

  console.log(`USDC (display)        $${fmt((await sally.prices.usd(Base.USDC)).asFloat, 4)}`);
  console.log(`WETH (display)        $${fmt((await sally.prices.usd(Base.WETH)).asFloat, 2)}`);
  console.log(`WETH (execution-aware)$${fmt((await sally.prices.usdImpact(Base.WETH)).asFloat, 2)}`);
  console.log(`WETH in WETH-terms     ${(await sally.prices.weth(Base.USDC)).asFloat.toFixed(8)}`);
  console.log(`WETH/USDC spot         ${fmt(Number(await sally.prices.spot(Base.WETH, Base.USDC)) / 1e18, 2)}`);
  console.log(`WETH USD liquidity    $${fmt(Number(await sally.prices.usdLiquidity(Base.WETH)) / 1e18, 0)}`);
  console.log(`  ↳ V3 only           $${fmt(Number(await sally.prices.usdLiquidity(Base.WETH, 3)) / 1e18, 0)}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
