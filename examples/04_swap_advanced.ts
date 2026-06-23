/**
 * Advanced swaps — native in, route inspection, custom safety, referral.
 *
 *     export SALLY_PRIVATE_KEY=0x…
 *     npx tsx examples/04_swap_advanced.ts
 */

import { KEY, RPC } from "./_shared.js";

import { SafetyConfig, SallyClient, Base, NATIVE } from "../dist/index.js";

function fmt(n: number, decimals: number): string {
  return n.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

async function main(): Promise<void> {
  const meKey = KEY;
  const sally = new SallyClient("base", RPC, { privateKey: meKey });
  const me = sally.requireAddress();

  // Inspect every candidate route the router found.
  console.log("== candidate routes (1 WETH -> USDC) ==");
  for (const c of await sally.swap.candidates(Base.WETH, Base.USDC, 10n ** 18n)) {
    console.log(`  ${c.label.padEnd(5)} steps=${c.route.stepCount} est=${fmt(Number(c.quotedOut) / 1e6, 2)} USDC`);
  }

  // Native ETH in — pass the NATIVE sentinel; the value is attached automatically.
  console.log("== native ETH -> USDC, tighter slippage, referral = self ==");
  const cfg = new SafetyConfig({ slippageBps: 30, priceImpactBlockBps: 1000 });
  const receipt = await sally.swap.execute(NATIVE, Base.USDC, 10n ** 17n, { config: cfg, referral: me });
  console.log(`  status=${receipt.status}`);

  // Referral fees accrue to the referral address; read them back.
  console.log("== referral fees earned ==");
  console.log(`  total owed: ${await sally.fees.totalReferralOwed(me)}`);
  console.log(`  by token  : ${JSON.stringify((await sally.fees.referralTokens(me)).asDict(), (_, v) => (typeof v === "bigint" ? v.toString() : v))}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
