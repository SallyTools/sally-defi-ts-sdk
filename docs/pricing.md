# Pricing

[← docs index](README.md) · [sally.tools](https://sally.tools) · `support@sally.tools`

All prices are `1e18`-scaled. Use `.asFloat` on a `PriceResult` to humanize.

## Display vs execution price (v2.0.2)

```ts
await sally.prices.usd(token);          // getUsdPrice  — spot-mid, for DISPLAY
await sally.prices.usdImpact(token);    // getUsdPriceImpact — execution-aware, for QUOTES
await sally.prices.weth(token);         // price in WETH (1e18)
await sally.prices.spot(tIn, tOut);     // getSpotPrice — raw mid between two tokens (1e18)
```

* **`usd`** is the spot mid-price — what you show in a UI.
* **`usdImpact`** factors in execution/price-impact — what you use for quoting and
  slippage math. For any non-trivial size, `usdImpact ≤ usd`.

> **Prices are estimates; swap output is exact.** `usd`, `usdImpact`, `spot` and
> `swap.quote(...).estimatedAmountOut` are `view`-computed estimates. When you
> actually swap, the SDK does **not** trust them: it `eth_call`s the real
> `executeHybridSwap` and ranks/sets `minOut` on the realized `amountOut`
> (`plan.simulatedOut`) — the exact amount you'd receive against current state.
> See [swap & safety → exact output](safety.md#exact-output-not-an-estimate).

```ts
const p = await sally.prices.usd(Base.WETH);
p.price;            // 1703190000000000000000n  (1e18-scaled)
p.asFloat;          // 1703.19
p.viaToken;         // base token it was priced through
```

## USD liquidity

```ts
await sally.prices.usdLiquidity(token);        // all versions, 1e18 USD
await sally.prices.usdLiquidity(token, 2);     // V2 only
await sally.prices.usdLiquidity(token, 3);     // V3 only
await sally.prices.usdLiquidity(token, 4);     // V4 only
```

## USD value of an amount

```ts
await sally.liquidity.usdValue(token, amount);   // usdValue(token, amount) → 1e18 USD
```

## Token safety

`tokenInfo` is both a pricing-adjacent and a safety call — see
[Swap & safety](safety.md#the-honeypot-probe).

```ts
(await sally.prices.tokenInfo(token)).isHoneypot;
```
