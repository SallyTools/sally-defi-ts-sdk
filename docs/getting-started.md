# Getting started

[← docs index](README.md) · [sally.tools](https://sally.tools) · `support@sally.tools`

## Install

```bash
npm install sally-defi-ts-sdk ethers
```

Node ≥ 18, `ethers >= 6`. No other setup — addresses and ABIs are bundled.

## Connect

```ts
import { SallyClient } from "sally-defi-ts-sdk";

// read-only: just an RPC
const sally = new SallyClient("base", "https://mainnet.base.org");

// with a signer (needed for writes)
const sally = new SallyClient("base", RPC, { privateKey: "0x…" });
```

Chain accepts `"base"` / `8453` and `"bsc"` / `56` (plus `bnb`, `binance`). The
RPC also reads from the `SALLY_RPC_URL` env var, the key from `SALLY_PRIVATE_KEY`.

```ts
await sally.isConnected();   // true
sally.chainId;               // 8453
sally.address;               // signer address or null
```

## First read

```ts
import { Base } from "sally-defi-ts-sdk";

(await sally.prices.usd(Base.USDC)).asFloat;                              // 1.0
Number((await sally.swap.quote(Base.WETH, Base.USDC, 10n ** 18n)).estimatedAmountOut) / 1e6;
await sally.wallet.balances(myAddr, [Base.WETH, Base.USDC]);
```

## First swap

```ts
// amounts are raw (base units); helper converts from human:
const amount = await sally.token(Base.WETH).toRaw("0.1");   // 0.1 WETH

const receipt = await sally.swap.execute(Base.WETH, Base.USDC, amount, { slippageBps: 50 });
receipt.status;          // 1
```

`execute` auto-approves, picks and simulates the best route, screens the output
token, and verifies you received the funds — see [Swap & safety](safety.md).

## Testing against a fork (no live funds)

```bash
anvil --fork-url $BASE_RPC --port 8547 --chain-id 8453 &
```
```ts
const sally = new SallyClient("base", "http://127.0.0.1:8547", { privateKey: ANVIL_KEY });
```

Anvil account #0 (`0xf39F…2266`) is funded on a fork; wrap ETH→WETH with
`cast send <WETH> "deposit()" --value 1ether`.

## Errors

```ts
import { SallyError, SallyConfigError, SallyRevert, SallyRouteError, SallySafetyError } from "sally-defi-ts-sdk";
```

* `SallyConfigError` — missing signer / bad chain.
* `SallyRevert` — on-chain revert, with the **decoded** custom-error `name` + `selector`.
* `SallyRouteError` — a route failed integrity (would touch the wrong pool).
* `SallySafetyError` — a safety guard blocked the swap (honeypot, tax, impact, balance delta).
