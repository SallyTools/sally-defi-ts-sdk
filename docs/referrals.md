# Referrals

[← docs index](README.md) · [sally.tools](https://sally.tools) · `support@sally.tools`

Sally has a built-in referral system. Every swap and liquidity action accepts a
`referral` address; the protocol accrues a share of the fee to that address,
claimable anytime. Build a referral program on top with zero extra contracts.

## Earn

Pass your referral address on any action:

```ts
await sally.swap.execute(Base.WETH, Base.USDC, 10n ** 18n, { referral: "0xYourRef" });

await sally.liquidity.addV2(4, Base.WETH, Base.USDC, 10n ** 15n, 2_000_000n, {
  referral: "0xYourRef",
});
```

## Read what's owed

Referral fees are tracked per token, on both controllers. The swap controller view:

```ts
await sally.fees.totalReferralOwed("0xYourRef");      // aggregate (1e18 USD terms)
await sally.fees.referralTokenCount("0xYourRef");     // number of distinct fee tokens
await sally.fees.referralTokens("0xYourRef");         // ReferralFeeTokens (paged)
await sally.fees.referralFee("0xYourRef", Base.USDC); // owed in one token (raw)
```

```ts
const r = await sally.fees.referralTokens("0xYourRef");
r.asDict();        // {tokenAddress: amount, …}
r.maxIndex;        // paging cursor
```

## Claim

```ts
await sally.fees.claimReferral([Base.USDC, Base.WETH]);     // swap-controller side
await sally.liquidity.claimReferralFees([Base.USDC]);       // liq-controller side
```

Both controllers track referral fees independently — claim on whichever side the
fees accrued (swaps → `fees.claimReferral`, liquidity ops → `liquidity.claimReferralFees`).

## Batch (protocol) fees

The same pattern exposes the protocol batch-fee accounting:

```ts
await sally.fees.batchFee(Base.USDC);
await sally.fees.claimBatch([Base.USDC]);
```

Questions about partner/referral terms → [`support@sally.tools`](mailto:support@sally.tools).
