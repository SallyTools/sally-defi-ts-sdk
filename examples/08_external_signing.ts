/**
 * Sign with your OWN wallet — build + simulate + decode, then broadcast yourself.
 *
 * Two signer options plus a keyless "build mode":
 *   - mnemonic seed phrase
 *   - external signing: the SDK never holds your key. It builds a vetted, simulated,
 *     ABI-decoded UNSIGNED transaction; you sign it with your own ethers wallet and
 *     broadcast.
 *
 *     npx tsx examples/08_external_signing.ts
 */

import { RPC } from "./_shared.js";

import { SallyClient, Base } from "../dist/index.js";

function fmt(n: number, decimals: number): string {
  return n.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

async function main(): Promise<void> {
  // --- Option A: a mnemonic seed phrase ---
  const mnemonic = "test test test test test test test test test test test junk"; // anvil default
  const signer = new SallyClient("base", RPC, { mnemonic, accountIndex: 0 });
  const myAddress = signer.requireAddress();
  console.log(`mnemonic wallet : ${myAddress}  can_sign=${signer.canSign}`);

  // --- Option B: external signing (no key in the SDK) ---
  const sally = new SallyClient("base", RPC, { address: myAddress }); // knows sender, holds no key
  console.log(`keyless client  : can_sign=${sally.canSign}`);

  // Build a swap WITHOUT a key. You get the vetted plan (what happens to your
  // wallet) plus the unsigned transaction(s) to sign yourself.
  const build = await sally.swap.execute(Base.WETH, Base.USDC, 10n ** 18n, { buildOnly: true });
  console.log(build.summary());
  console.log(`  expected out : ${fmt(Number(build.plan.expectedOut) / 1e6, 2)} USDC`);
  console.log(`  min received : ${fmt(Number(build.plan.minOut) / 1e6, 2)} USDC`);
  console.log(`  price impact : ${build.plan.priceImpactBps} bps   safe=${build.plan.isSafe}`);
  console.log(`  needs approve: ${build.needsApproval}`);
  console.log(`  unsigned swap tx -> to=${build.swapTx.to}  nonce=${build.swapTx.nonce}`);

  // Now sign with YOUR own ethers wallet and broadcast:
  //   import { Wallet } from "ethers";
  //   const acct = new Wallet(MY_KEY, sally.w3);   // or a hardware/browser wallet
  //   if (build.needsApproval) {
  //     await (await acct.sendTransaction(build.approveTx)).wait();
  //   }
  //   await (await acct.sendTransaction(build.swapTx)).wait();

  // Preview ANY contract call (decoded function + args + simulated result):
  const fn = sally.swapContract.getFunction("getBestSwapPath");
  const [name, args] = sally.decodeCall(fn, [Base.WETH, Base.USDC, 10n ** 18n]);
  console.log(`decoded call    : ${name}(${Object.keys(args).join(", ")})`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
