# API reference

[← docs index](README.md) · [sally.tools](https://sally.tools) · `support@sally.tools`

Generated from the SDK source. Every method below is `client.<namespace>.<method>`
and returns a `Promise` (every call is async in TypeScript — `await` it).
The async client (`sally-defi-ts-sdk/aio`'s `AsyncSallyClient`) mirrors a subset —
see [advanced.md](advanced.md).

## `client.prices`

| method | signature | description |
|---|---|---|
| `spot` | `(tokenIn: string, tokenOut: string) => Promise<bigint>` | Raw spot mid-price of `tokenIn` in `tokenOut` (1e18). |
| `tokenInfo` | `(token: string, opts?: { probeValue?: bigint \| null }) => Promise<TokenInfo>` | Honeypot / buy-sell-tax round-trip probe. `getTokenInfos`. |
| `usd` | `(token: string) => Promise<PriceResult>` | Spot-mid USD price (1e18) — for display. `getUsdPrice`. |
| `usdImpact` | `(token: string) => Promise<PriceResult>` | Execution-aware USD price (1e18) — for quotes. `getUsdPriceImpact`. |
| `usdLiquidity` | `(token: string, version?: number \| null) => Promise<bigint>` | Aggregate USD liquidity behind a token (1e18). |
| `weth` | `(token: string) => Promise<PriceResult>` | Price denominated in WETH (1e18). `getWethPrice`. |

## `client.swap`

| method | signature | description |
|---|---|---|
| `candidates` | `(tokenIn: string, tokenOut: string, amountIn: bigint) => Promise<RouteCandidate[]>` | All distinct quoted routes (best / deep / per-version), deduped by pools. |
| `deadline` | `(secs?: number \| null) => number` |  |
| `execute` | `(tokenIn: string, tokenOut: string, amountIn: bigint, opts?: ExecuteOptions) => Promise<any>` | Plan (vet + simulate), enforce guards, send, verify balance delta. |
| `minOut` | `(amountOut: bigint \| SwapPath \| null, slippageBps: number) => bigint` | Slippage floor: `amountOut * (1 - bps/10000)`. |
| `perHopSlippageBps` | `() => Promise<number>` |  |
| `plan` | `(tokenIn: string, tokenOut: string, amountIn: bigint, opts?: { slippageBps?: number \| null; config?: SafetyConfig \| null; sender?: string \| null }) => Promise<SwapPlan>` | Build a fully-vetted `SwapPlan` without sending anything. |
| `poolManagerV4` | `() => Promise<string>` |  |
| `quote` | `(tokenIn: string, tokenOut: string, amountIn: bigint) => Promise<SwapPath>` | Best cross-version route for `amountIn`. `getBestSwapPath`. |
| `quoteDeep` | `(tokenIn: string, tokenOut: string, amountIn: bigint) => Promise<SwapPath>` | Deeper, more exhaustive route search. `getBestSwapPathDeep` (Lens). |
| `quoteV2` | `(tokenIn: string, tokenOut: string, amountIn: bigint) => Promise<SwapPath>` |  |
| `quoteV3` | `(tokenIn: string, tokenOut: string, amountIn: bigint) => Promise<SwapPath>` |  |
| `quoteV4` | `(tokenIn: string, tokenOut: string, amountIn: bigint) => Promise<SwapPath>` |  |
| `simulateRoute` | `(route: SwapPath, amountIn: bigint, opts?: { value?: bigint; sender?: string \| null }) => Promise<bigint \| null>` | `eth_call` the real `executeHybridSwap` and return realized output. |
| `tokenInfo` | `(token: string, opts?: { probeValue?: bigint \| null }) => Promise<TokenInfo>` | Honeypot / buy-sell-tax round-trip probe. `getTokenInfos`. |
| `usdStables` | `() => Promise<string[]>` | Stablecoins the protocol prices against. `getUsdStables`. |
| `wnative` | `() => Promise<string>` | Wrapped-native token address. |

`ExecuteOptions = { slippageBps?, minOutput?, path?, referral?, deadline?, config?, approval?, force?, buildOnly?, tx? }`
(`approval`: `"approve" \| "permit" \| "none"`).

## `client.wallet`

| method | signature | description |
|---|---|---|
| `balances` | `(wallet: string, tokens: string[]) => Promise<WalletBalance[]>` | Balances + USD value for `tokens`. `getWalletBalance`. |
| `balancesRaw` | `(wallet: string, tokens: string[]) => Promise<WalletBalance[]>` | Same but the gas-lean variant. `getWalletBalanceRaw`. |
| `totalUsd` | `(wallet: string, tokens: string[]) => Promise<number>` | Sum of USD value across `tokens` (float, human units). |

## `client.liquidity`

| method | signature | description |
|---|---|---|
| `addSlipstream` | `(dexId: number, token0: string, token1: string, tickSpacing: number, tickLower: number, tickUpper: number, amount0: bigint, amount1: bigint, opts?: { amount0Min?, amount1Min?, referral?, lockDays?, deadline?, sqrtPriceX96?, approve?, tx? }) => Promise<any>` |  |
| `addV2` | `(dexId: number, tokenA: string, tokenB: string, amountA: bigint, amountB: bigint, opts?: { amountAMin?, amountBMin?, lockDays?, referral?, deadline?, approve?, tx? }) => Promise<any>` |  |
| `addV3` | `(dexId: number, token0: string, token1: string, fee: number, tickLower: number, tickUpper: number, amount0: bigint, amount1: bigint, opts?: { amount0Min?, amount1Min?, lockDays?, referral?, deadline?, approve?, tx? }) => Promise<any>` |  |
| `addV4` | `(dexId: number, poolKey: [string, string, number, number, string], tickLower: number, tickUpper: number, liquidity: bigint, amount0Max: bigint, amount1Max: bigint, amount0: bigint, amount1: bigint, opts?: { lockDays?, referral?, deadline?, approve?, tx? }) => Promise<any>` | poolKey = [currency0, currency1, fee, tickSpacing, hooks]. |
| `claimBatchFees` | `(tokens: string[], tx?: Tx) => Promise<any>` |  |
| `claimFeesV3` | `(npm: string, tokenId: bigint, recipient?: string \| null, tx?: Tx) => Promise<any>` |  |
| `claimFeesV3Locked` | `(tokenId: bigint, recipient: string, outputToken: string, tx?: Tx) => Promise<any>` |  |
| `claimFeesV4` | `(npm: string, tokenId: bigint, recipient?: string \| null, tx?: Tx) => Promise<any>` |  |
| `claimFeesV4Locked` | `(npm: string, tokenId: bigint, recipient: string, tx?: Tx) => Promise<any>` |  |
| `claimReferralFees` | `(tokens: string[], tx?: Tx) => Promise<any>` |  |
| `claimableFees` | `(npm: string, tokenId: bigint) => Promise<ClaimableFees>` |  |
| `deadline` | `(secs?: number) => number` |  |
| `decreaseV3` | `(npm: string, tokenId: bigint, liquidity: bigint, opts?: { amount0Min?, amount1Min?, deadline?, referral?, tx? }) => Promise<any>` |  |
| `decreaseV4` | `(npm: string, tokenId: bigint, liquidity: bigint, amount0Min: bigint, amount1Min: bigint, opts?: { deadline?, referral?, tx? }) => Promise<any>` |  |
| `dex` | `(version: number, index: number) => Promise<any[]>` |  |
| `dexCount` | `(version: number) => Promise<number>` |  |
| `dexes` | `(version: number) => Promise<any[][]>` | All registered DEXes for a version (name, router/factory, …, enabled). |
| `harvestOp` | `(op: number, data: string, tx?: Tx) => Promise<any>` |  |
| `increaseV3` | `(npm: string, tokenId: bigint, amount0: bigint, amount1: bigint, opts?: { amount0Min?, amount1Min?, deadline?, referral?, tx? }) => Promise<any>` |  |
| `increaseV4` | `(npm: string, tokenId: bigint, liquidity: bigint, amount0Max: bigint, amount1Max: bigint, amount0: bigint, amount1: bigint, opts?: { deadline?, referral?, tx? }) => Promise<any>` |  |
| `isPaused` | `() => Promise<boolean>` |  |
| `lockKeys` | `(wallet: string) => Promise<string[]>` |  |
| `lockV2` | `(pair: string, amount: bigint, lockDays: number, tx?: Tx) => Promise<any>` |  |
| `lockV3` | `(npm: string, tokenId: bigint, lockDays: number, tx?: Tx) => Promise<any>` |  |
| `lockV4` | `(npm: string, tokenId: bigint, lockDays: number, tx?: Tx) => Promise<any>` |  |
| `locks` | `(wallet: string) => Promise<Lock[]>` |  |
| `massClaimFees` | `(npms: string[], tokenIds: bigint[], outputToken: string, tx?: Tx) => Promise<any>` | Claim fees from many positions at once into one token. `massClaimFees`. |
| `maxLocksPerOwner` | `() => Promise<number>` |  |
| `minLockDays` | `() => Promise<number>` |  |
| `opFee` | `(amount: bigint) => Promise<[bigint, bigint]>` | Harvest/op fee split. `getOpFee(amount) -> [fee, net]`. |
| `poolStateV2` | `(pair: string) => Promise<V2PoolState>` |  |
| `poolStateV3` | `(pool: string) => Promise<V3PoolState>` |  |
| `poolStateV4` | `(poolKey: [string, string, number, number, string]) => Promise<V4PoolState>` |  |
| `positionsV2` | `(wallet: string, pairs: string[]) => Promise<V2Position[]>` |  |
| `positionsV3` | `(wallet: string, start?: number, end?: number) => Promise<V3Position[]>` |  |
| `positionsV4` | `(wallet: string, start?: number, end?: number) => Promise<V4Position[]>` |  |
| `priceOracle` | `() => Promise<string>` |  |
| `removeV2` | `(dexId: number, tokenA: string, tokenB: string, liquidity: bigint, opts?: { amountAMin?, amountBMin?, deadline?, referral?, tx? }) => Promise<any>` | Remove V2 LP. `removeLiquidityV2(dexId, tokenA, tokenB, lpAmount, …)`. |
| `totalLockedLp` | `(pair: string) => Promise<bigint>` |  |
| `unlockV2` | `(lockKey: string, tx?: Tx) => Promise<any>` |  |
| `unlockV3` | `(npm: string, tokenId: bigint, tx?: Tx) => Promise<any>` |  |
| `unlockV4` | `(npm: string, tokenId: bigint, tx?: Tx) => Promise<any>` |  |
| `usdValue` | `(token: string, amount: bigint) => Promise<bigint>` | USD value (1e18) of `amount` of `token`. `usdValue`. |
| `v2LockNonce` | `(wallet: string) => Promise<bigint>` | Current V2 lock nonce of a wallet. |

## `client.fees`

| method | signature | description |
|---|---|---|
| `batchFee` | `(token: string) => Promise<bigint>` |  |
| `claimBatch` | `(tokens: string[], tx?: Tx) => Promise<any>` |  |
| `claimReferral` | `(tokens: string[], tx?: Tx) => Promise<any>` |  |
| `feeBasisPoints` | `() => Promise<bigint>` |  |
| `feeThreshold` | `() => Promise<bigint>` |  |
| `referralFee` | `(user: string, token: string) => Promise<bigint>` |  |
| `referralTokenCount` | `(user: string) => Promise<number>` |  |
| `referralTokens` | `(user: string, start?: number, stop?: number) => Promise<ReferralFeeTokens>` | Paged referral-fee balances. `getReferralFeeTokens(user, start, stop)`. |
| `swapFee` | `(amount: bigint) => Promise<[bigint, bigint]>` | Fee split for an amount. `getSwapFee(amount) -> [fee, net]`. |
| `totalReferralOwed` | `(user: string) => Promise<bigint>` |  |

## Sign-externally (build / preview)

`client.preview(fn, args?, opts?) => Promise<TxPreview>` · `client.decodeCall(fn, args?) => [name, args]` ·
`client.send(fn, args?, { buildOnly: true }) => Promise<Record<string, any>>` (unsigned) ·
`swap.execute(..., { buildOnly: true }) => Promise<SwapBuild>` ·
`token.buildApprove(spender, amount?) => Promise<Record<string, any>>`.

`TxPreview` (`.unsignedTx`, `.function`, `.args`, `.simulatedReturn`, `.revert`,
`.willRevert`, `.gas`, `.summary()`). `SwapBuild` (`.plan`, `.swapTx`,
`.approveTx`, `.needsApproval`, `.isSafe`, `.summary()`).

## Typed results (`sally-defi-ts-sdk`)

`SwapStep`, `SwapPath` (`.estimatedAmountOut`, `.activeSteps`, `.poolAddresses`,
`.checkIntegrity`, `.toTuple`), `TokenInfo` (`.isHoneypot`, `.buyTaxBps`,
`.sellTaxBps`), `PriceResult` (`.asFloat`), `WalletBalance` (`.balanceFloat`,
`.usdValueFloat`), `V2/V3/V4Position`, `V2/V3/V4PoolState`, `Lock` (`.kindName`),
`ClaimableFees`, `ReferralFeeTokens` (`.asDict`).

## Safety (`sally-defi-ts-sdk`)

`SafetyConfig`, `SwapPlan` (`.isSafe`, `.expectedOut`, `.summary`), `RouteCandidate`.

## Permit / Permit2

`Token.supportsPermit()`, `Token.permit(spender, value)`, `client.permit2`,
`signPermitSingle`, `signPermit2612`, `PERMIT2_ADDRESS`.

## Errors (`sally-defi-ts-sdk`)

`SallyError` · `SallyConfigError` · `SallyRevert` (`.name`, `.selector`, `.argsDecoded`) ·
`SallyRouteError` · `SallySafetyError` (`.reasons`).

## Client

`new SallyClient(chain, rpcUrl, { privateKey?, mnemonic?, accountIndex?, account?,
address?, poa?, safety?, privateRpcUrl?, gasMultiplier? })` — `.address`, `.canSign`,
namespaces `.prices .swap .wallet .liquidity .fees .permit2`, raw contracts
`.swapContract .liquidityContract .lensContract .sidecarContract`, plumbing
`.call() .preview() .decodeCall() .buildTx() .send(…, { buildOnly }) .token()
.withAccount()`. `gasMultiplier` defaults to `1.25`.

---
Support: [`support@sally.tools`](mailto:support@sally.tools) · [sally.tools](https://sally.tools)
