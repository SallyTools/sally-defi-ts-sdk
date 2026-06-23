/**
 * Wallet balances (with live USD) and the referral system.
 *
 *     npx tsx examples/07_wallet_and_referrals.ts
 */

import { RPC } from "./_shared.js";

import { SallyClient, Base } from "../dist/index.js";

const WALLET = "0x7777D7dC7ea65F33EC126165e03C6B6030887777";

function fmt(n: number, decimals: number): string {
  return n.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

async function main(): Promise<void> {
  const sally = new SallyClient("base", RPC);

  console.log("== wallet balances ==");
  for (const b of await sally.wallet.balances(WALLET, [Base.WETH, Base.USDC, Base.cbBTC])) {
    console.log(`  ${b.token.slice(0, 10)}…  ${b.balanceFloat.toFixed(6).padStart(14)}  ≈ $${fmt(b.usdValueFloat, 2)}`);
  }
  console.log(`  total: $${fmt(await sally.wallet.totalUsd(WALLET, [Base.WETH, Base.USDC]), 2)}`);

  // Referral system: pass referral=<your address> on any swap/liquidity action
  // to accrue fees, then read and claim them:
  console.log("== referral fees for an address ==");
  console.log(`  total owed: ${await sally.fees.totalReferralOwed(WALLET)}`);
  console.log(`  token count: ${await sally.fees.referralTokenCount(WALLET)}`);
  // With a signer:  sally.fees.claimReferral([Base.USDC, Base.WETH])
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
