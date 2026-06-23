/**
 * Async client — concurrent reads and a swap.
 *
 *     export SALLY_PRIVATE_KEY=0x…
 *     npx tsx examples/09_async.ts
 */

import { KEY, RPC } from "./_shared.js";

import { AsyncSallyClient } from "../dist/aio/index.js";
import { Base } from "../dist/index.js";

function fmt(n: number, decimals: number): string {
  return n.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

async function main(): Promise<void> {
  const sally = new AsyncSallyClient("base", RPC, { privateKey: KEY });

  // Many reads at once.
  const [usd, quote, liq, paused] = await Promise.all([
    sally.prices.usd(Base.USDC),
    sally.swap.quote(Base.WETH, Base.USDC, 10n ** 18n),
    sally.prices.usdLiquidity(Base.WETH),
    sally.liquidity.isPaused(),
  ]);
  console.log(`USDC $${usd.asFloat.toFixed(4)} | 1 WETH -> ${fmt(Number(quote.estimatedAmountOut) / 1e6, 2)} USDC`);
  console.log(`WETH liquidity $${fmt(Number(liq) / 1e18, 0)} | paused ${paused}`);

  // plan() simulates all candidate routes concurrently.
  const plan = await sally.swap.plan(Base.WETH, Base.USDC, 10n ** 18n);
  console.log(plan.summary());
  if (plan.isSafe) {
    const r = await sally.swap.execute(Base.WETH, Base.USDC, 10n ** 18n, { slippageBps: 50 });
    console.log(`async swap status=${r.status}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
