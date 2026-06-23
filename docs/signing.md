# Signing — keys, mnemonics & your own wallet

[← docs index](README.md) · [sally.tools](https://sally.tools) · `support@sally.tools`

The SDK signs nothing you don't ask it to. Pick how transactions get signed.

## Signer options

```ts
import { SallyClient } from "sally-defi-ts-sdk";

// 1) private key (or SALLY_PRIVATE_KEY env var)
new SallyClient("base", RPC, { privateKey: "0x…" });

// 2) mnemonic seed phrase (or SALLY_MNEMONIC env var); HD index selectable
new SallyClient("base", RPC, { mnemonic: "word1 … word12", accountIndex: 0 });

// 3) your own pre-built ethers signer
import { Wallet } from "ethers";
new SallyClient("base", RPC, { account: new Wallet("0x…") });

// 4) external signing — NO key in the SDK (see below)
new SallyClient("base", RPC, { address: "0xYourWallet" });
```

`client.canSign` is `true` only for 1–3. `client.address` is the sender in all
four (including keyless).

## External signing — build, simulate, then sign yourself

In keyless mode the SDK knows your address (for nonce/gas) but holds no key. Every
write can return a **vetted, simulated, ABI-decoded unsigned transaction** that you
sign with your own ethers / hardware / browser wallet and broadcast.

### A swap

```ts
const sally = new SallyClient("base", RPC, { address: "0xYourWallet" });

const build = await sally.swap.execute(Base.WETH, Base.USDC, 10n ** 18n, { buildOnly: true });

// What happens to your wallet — without a key:
build.plan.isSafe;          // honeypot/tax screened, route integrity-checked
build.plan.expectedOut;     // simulated/quoted output
build.plan.minOut;          // slippage floor
build.plan.priceImpactBps;

// Unsigned transactions to sign yourself:
build.needsApproval;        // true → sign build.approveTx before the swap
build.approveTx;            // unsigned ERC-20 approve (or null)
build.swapTx;               // unsigned executeHybridSwap

import { Wallet } from "ethers";
const acct = new Wallet(MY_KEY, sally.w3);   // or a hardware / browser wallet
if (build.needsApproval) {
  await (await acct.sendTransaction(build.approveTx)).wait();
}
await (await acct.sendTransaction(build.swapTx)).wait();
```

### Any contract call

`preview` builds + simulates + decodes a single call so you see exactly what it
does before signing:

```ts
const fn = sally.swapContract.getFunction("executeHybridSwap");
const p = await sally.preview(fn, [route, amount, minOut, dl, ref], { value: 0n });
p.function;          // 'executeHybridSwap'
p.args;              // decoded named arguments
p.simulatedReturn;   // decoded eth_call result (the amountOut)
p.revert;            // decoded revert reason if it would fail
p.willRevert;
p.unsignedTx;        // sign + broadcast yourself
p.summary();
```

`client.decodeCall(fn, args?)` returns just `[functionName, { arg: value }]`.
`client.send(fn, args?, { buildOnly: true })` returns just the unsigned tx for any call;
`token.buildApprove(spender, amount?)` returns an unsigned approve.

## Why use it

- **Custody stays with you.** Hardware wallets, browser wallets, MPC, server-side
  signers — the SDK builds, you sign.
- **See before you sign.** Decoded function + simulated outcome + revert reason +
  the full swap plan (expected output, slippage floor, honeypot/tax, price impact).
- **Same safety vetting** as a normal `execute` — route integrity, honeypot screen,
  and price-impact checks run during the build.
