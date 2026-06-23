/**
 * Swap — the safe default flow: plan (vet) then execute.
 *
 * Needs a funded signer (anvil account #0 on a fork is fine):
 *     export SALLY_PRIVATE_KEY=0x…
 *     npx tsx examples/03_swap.ts
 */

import { KEY, RPC } from "./_shared.js";

import { SallyClient, Base } from "../dist/index.js";

function fmt(n: number, decimals: number): string {
  return n.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

async function main(): Promise<void> {
  const sally = new SallyClient("base", RPC, { privateKey: KEY });
  const amountIn = await sally.token(Base.WETH).toRaw("1"); // 1 WETH in base units

  // 1) Plan: compares every route, simulates each on-chain, screens the output
  //    token. Nothing is sent yet.
  const plan = await sally.swap.plan(Base.WETH, Base.USDC, amountIn);
  console.log(plan.summary());
  console.log(`  routes compared : ${plan.candidates.length}`);
  console.log(`  est. output     : ${fmt(Number(plan.expectedOut) / 1e6, 2)} USDC`);
  console.log(`  min @0.5%       : ${fmt(Number(plan.minOut) / 1e6, 2)} USDC`);
  console.log(`  price impact    : ${plan.priceImpactBps} bps`);
  if (!plan.isSafe) {
    console.log(`  BLOCKED: ${plan.blockReasons}`);
    return;
  }

  // 2) Execute: same vetting, auto-approve, send, then assert the received
  //    balance actually grew by >= min_out.
  const receipt = await sally.swap.execute(Base.WETH, Base.USDC, amountIn, { slippageBps: 50 });
  console.log(`swap tx ${receipt.hash}  status=${receipt.status}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
