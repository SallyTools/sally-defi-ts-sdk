# Liquidity

[← docs index](README.md) · [sally.tools](https://sally.tools) · `support@sally.tools`

Add, manage, lock and harvest liquidity across V2, V3, V4 and Slipstream CL.
Reads come from the Sidecar views (served through the liq proxy). Add-liquidity
methods auto-approve the ERC-20 sides to the liq proxy and default mins to 0,
`lockDays` to 0, `referral` to zero and `deadline` to now + 20 min.

## DEX registry

Every add takes a `dexId` from the on-chain registry:

```ts
await sally.liquidity.dexCount(2);        // how many V2 dexes
await sally.liquidity.dexes(2);           // [[name, router, factory, …], …]
// e.g. on Base: 0 Aerodrome Volatile · 1 Aerodrome Stable · 2 BaseSwap · 3 Sushi · 4 Uniswap V2
```

## Add liquidity

```ts
// V2
await sally.liquidity.addV2(4, Base.WETH, Base.USDC, 10n ** 15n, 2_000_000n, {
  amountAMin: 0n, amountBMin: 0n, lockDays: 0, referral: ZERO,
});

// V3 (concentrated) — needs fee tier + tick range
await sally.liquidity.addV3(dexId, token0, token1, 3000, -887220, 887220, amount0, amount1);

// V4 — poolKey = [currency0, currency1, fee, tickSpacing, hooks]
await sally.liquidity.addV4(dexId, poolKey, tickLower, tickUpper,
  liquidity, amount0Max, amount1Max, amount0, amount1);

// Slipstream (Aerodrome CL)
await sally.liquidity.addSlipstream(dexId, token0, token1, tickSpacing,
  tickLower, tickUpper, amount0, amount1);
```

## Increase / decrease / remove

```ts
await sally.liquidity.increaseV3(npm, tokenId, amount0, amount1);
await sally.liquidity.decreaseV3(npm, tokenId, liquidity);
await sally.liquidity.increaseV4(npm, tokenId, liquidity, amount0Max, amount1Max, amount0, amount1);
await sally.liquidity.decreaseV4(npm, tokenId, liquidity, amount0Min, amount1Min);
await sally.liquidity.removeV2(dexId, tokenA, tokenB, liquidity, { amountAMin: 0n, amountBMin: 0n });
```

## Locks

```ts
await sally.liquidity.lockV2(pair, amount, lockDays);
await sally.liquidity.lockV3(npm, tokenId, lockDays);
await sally.liquidity.lockV4(npm, tokenId, lockDays);
await sally.liquidity.unlockV2(lockKey);
await sally.liquidity.unlockV3(npm, tokenId);
await sally.liquidity.unlockV4(npm, tokenId);

await sally.liquidity.locks(wallet);              // Lock[]
await sally.liquidity.lockKeys(wallet);           // bytes32[]
await sally.liquidity.minLockDays();              // 7
await sally.liquidity.maxLocksPerOwner();         // 256
```

## Claim fees & harvest

```ts
await sally.liquidity.claimableFees(npm, tokenId);             // ClaimableFees (preview)
await sally.liquidity.claimFeesV3(npm, tokenId);               // → recipient (defaults to you)
await sally.liquidity.claimFeesV4(npm, tokenId);
await sally.liquidity.claimFeesV3Locked(tokenId, recipient, outputToken);
await sally.liquidity.claimFeesV4Locked(npm, tokenId, recipient);
// claim from many positions into ONE token:
await sally.liquidity.massClaimFees([npm1, npm2], [id1, id2], Base.USDC);
await sally.liquidity.harvestOp(op, data);
```

## Reads

```ts
await sally.liquidity.positionsV2(wallet, [pairs]);     // V2Position[]
await sally.liquidity.positionsV3(wallet, 0, 50);       // V3Position[]
await sally.liquidity.positionsV4(wallet, 0, 50);       // V4Position[]
await sally.liquidity.poolStateV2(pair);                // V2PoolState
await sally.liquidity.poolStateV3(pool);                // V3PoolState
await sally.liquidity.poolStateV4(poolKey);             // V4PoolState
await sally.liquidity.isPaused();                       // protocol pause flag
```

> ⚠️ V4 is Base-only. On BSC the `*V4` methods will revert (no V4 deployment).
