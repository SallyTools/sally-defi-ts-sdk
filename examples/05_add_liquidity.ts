/**
 * Add liquidity — V2 (any DEX) and V3 (concentrated, time-locked).
 *
 *     export SALLY_PRIVATE_KEY=0x…
 *     npx tsx examples/05_add_liquidity.ts
 *
 * Notes:
 * - V2 LP can be added unlocked or with a time-lock (`lockDays`).
 * - V3/V4 positions are minted into the controller's lock vault, so they require
 *   `lockDays >= 7` (the on-chain MIN_LOCK_DAYS).
 */

import { KEY, RPC } from "./_shared.js";

import { SallyClient, Base } from "../dist/index.js";

async function main(): Promise<void> {
  const sally = new SallyClient("base", RPC, { privateKey: KEY });
  const me = sally.requireAddress();

  // Make sure we hold both sides (wrap ETH, buy USDC) — fork convenience.
  const weth = sally.token(Base.WETH);
  const usdc = sally.token(Base.USDC);
  if ((await usdc.balanceOf(me)) < 10n * 10n ** 6n) {
    await sally.swap.execute(Base.WETH, Base.USDC, 10n ** 18n, { slippageBps: 200 });
  }

  // Which DEXes are available?
  console.log("V2 DEXes:", (await sally.liquidity.dexes(2)).map((d) => d[0]));
  console.log("V3 DEXes:", (await sally.liquidity.dexes(3)).map((d) => d[0]));

  // --- V2 (Uniswap V2 = dex_id 4 on Base) ---
  console.log("== add V2 liquidity (WETH/USDC) ==");
  let r = await sally.liquidity.addV2(
    4, Base.WETH, Base.USDC,
    await weth.toRaw("0.001"), await usdc.toRaw("3"),
    { amountAMin: 0n, amountBMin: 0n, lockDays: 0 },
  );
  console.log(`  status=${r.status}`);

  // --- V3 (Uniswap V3 = dex_id 0), full range, locked 30 days ---
  console.log("== add V3 concentrated liquidity (locked 30d) ==");
  r = await sally.liquidity.addV3(
    0, Base.WETH, Base.USDC, 3000,
    -887220, 887220,
    await weth.toRaw("0.001"), await usdc.toRaw("3"),
    { lockDays: 30 },
  );
  console.log(`  status=${r.status}`);

  // Your locked positions:
  const locks = await sally.liquidity.locks(me);
  console.log(`== ${locks.length} active lock(s) ==`);
  for (const lk of locks.slice(0, 5)) {
    console.log(`  ${lk.kindName}  unlock_at=${lk.unlockTime}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
