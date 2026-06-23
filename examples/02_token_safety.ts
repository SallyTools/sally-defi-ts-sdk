/**
 * Token safety — honeypot / buy-sell-tax screen before trading. Read-only.
 *
 *     npx tsx examples/02_token_safety.ts
 */

import { RPC } from "./_shared.js";

import { SallyClient, Base } from "../dist/index.js";

async function screen(sally: SallyClient, token: string): Promise<void> {
  const info = await sally.prices.tokenInfo(token);
  const verdict = info.isHoneypot ? "HONEYPOT — do not trade" : "tradeable";
  console.log(`${token.slice(0, 10)}…  ${verdict}`);
  console.log(`   buy ok=${info.buySuccess}  sell ok=${info.sellSuccess}`);
  console.log(`   buy tax=${info.buyTaxBps}bps  sell tax=${info.sellTaxBps}bps`);
}

async function main(): Promise<void> {
  const sally = new SallyClient("base", RPC);
  for (const token of [Base.USDC, Base.WETH, Base.cbBTC]) {
    await screen(sally, token);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
