/**
 * Manage liquidity — inspect positions, pools, locks and claimable fees.
 *
 * Read-only (no signer needed) for the inspection calls.
 *     npx tsx examples/06_manage_liquidity.ts
 */

import { RPC } from "./_shared.js";

import { SallyClient, Base } from "../dist/index.js";

// Any address that holds Sally positions (public address, read-only demo).
const WALLET = "0x7777D7dC7ea65F33EC126165e03C6B6030887777";

function fmt(n: number, decimals: number): string {
  return n.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

async function main(): Promise<void> {
  const sally = new SallyClient("base", RPC);

  console.log("== V3 positions ==");
  for (const p of await sally.liquidity.positionsV3(WALLET, 0, 5)) {
    console.log(`  #${p.tokenId} ${p.token0.slice(0, 8)}…/${p.token1.slice(0, 8)}… fee=${p.fee} L=${p.liquidity}`);
    const fees = await sally.liquidity.claimableFees(p.positionManager, p.tokenId);
    console.log(`     claimable: ${fees.amount0} ${fees.token0.slice(0, 8)}… + ${fees.amount1} ${fees.token1.slice(0, 8)}…`);
  }

  console.log("== locks ==");
  for (const lk of (await sally.liquidity.locks(WALLET)).slice(0, 5)) {
    console.log(`  ${lk.kindName}  unlock_at=${lk.unlockTime}`);
  }

  console.log("== pool state (a known V3 pool via a position) ==");
  const pos = await sally.liquidity.positionsV3(WALLET, 0, 1);
  if (pos.length) {
    // usd_value of 1 WETH as a sanity read
    console.log(`  usd_value(1 WETH) = $${fmt(Number(await sally.liquidity.usdValue(Base.WETH, 10n ** 18n)) / 1e18, 2)}`);
  }
  console.log(`  protocol paused? ${await sally.liquidity.isPaused()}`);

  // With a signer you would claim fees into one token:
  //   sally.liquidity.claimFeesV3(npm, tokenId)
  //   sally.liquidity.massClaimFees([npm1, npm2], [id1, id2], Base.USDC)
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
