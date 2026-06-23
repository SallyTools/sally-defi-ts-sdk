/**
 * Pricing & token-safety reads (Lens views via the swap proxy).
 *
 * v2.0.2 pricing model:
 *
 * - {@link Prices.usd} — `getUsdPrice` = **spot-mid**, for *display*.
 * - {@link Prices.usdImpact} — `getUsdPriceImpact` = **execution-aware** realised
 *   price, for quotes / slippage math.
 * - {@link Prices.spot} — `getSpotPrice(tokenIn, tokenOut)`, raw mid between two tokens.
 */

import { Contract, getAddress } from "ethers";
import type { SallyClient } from "../client.js";
import { PriceResult, TokenInfo } from "../types.js";
import { SafetyConfig } from "../safety.js";
import { ZERO } from "../token.js";

export class Prices {
  private _c: SallyClient;
  private _lens: Contract;

  constructor(client: SallyClient) {
    this._c = client;
    this._lens = client.lensContract;
  }

  private _addr(a: string): string {
    return getAddress(a);
  }

  // -- USD pricing ------------------------------------------------------- //
  /** Spot-mid USD price (1e18) — for display. `getUsdPrice`. */
  async usd(token: string): Promise<PriceResult> {
    const r = await this._c.call(this._lens.getFunction("getUsdPrice"), [this._addr(token)]);
    return PriceResult.fromRaw(r);
  }

  /** Execution-aware USD price (1e18) — for quotes. `getUsdPriceImpact`. */
  async usdImpact(token: string): Promise<PriceResult> {
    const r = await this._c.call(this._lens.getFunction("getUsdPriceImpact"), [this._addr(token)]);
    return PriceResult.fromRaw(r);
  }

  /** Price denominated in WETH (1e18). `getWethPrice`. */
  async weth(token: string): Promise<PriceResult> {
    const r = await this._c.call(this._lens.getFunction("getWethPrice"), [this._addr(token)]);
    return PriceResult.fromRaw(r);
  }

  /**
   * Raw spot mid-price of `tokenIn` in `tokenOut` (1e18).
   *
   * `getSpotPrice(tokenIn, tokenOut)`.
   */
  async spot(tokenIn: string, tokenOut: string): Promise<bigint> {
    return BigInt(
      await this._c.call(this._lens.getFunction("getSpotPrice"), [this._addr(tokenIn), this._addr(tokenOut)]),
    );
  }

  // -- USD liquidity ----------------------------------------------------- //
  /**
   * Aggregate USD liquidity behind a token (1e18).
   *
   * `version` in {2,3,4} targets a single DEX generation; `null`/`undefined` sums all.
   */
  async usdLiquidity(token: string, version: number | null = null): Promise<bigint> {
    const a = this._addr(token);
    const name = {
      null: "getUsdLiquidity",
      2: "getUsdLiquidityV2",
      3: "getUsdLiquidityV3",
      4: "getUsdLiquidityV4",
    }[version === null ? "null" : version];
    return BigInt(await this._c.call(this._lens.getFunction(name!), [a]));
  }

  // -- token safety ------------------------------------------------------ //
  /**
   * Honeypot / buy-sell-tax round-trip probe. `getTokenInfos`.
   *
   * The on-chain probe only runs with `tx.origin == 0` and a native probe
   * balance, so this is called with `from = 0x0` and `probeValue` attached —
   * anything else returns all-zero.
   */
  async tokenInfo(token: string, opts: { probeValue?: bigint | null } = {}): Promise<TokenInfo> {
    let probeValue = opts.probeValue ?? null;
    if (probeValue === null) {
      probeValue = new SafetyConfig().probeValue;
    }
    const r = await this._lens.getFunction("getTokenInfos").staticCall(this._addr(token), {
      from: ZERO,
      value: probeValue,
    });
    return TokenInfo.fromRaw(r);
  }
}
