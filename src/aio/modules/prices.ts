/** Async pricing & token-safety reads. */

import { Contract, getAddress } from "ethers";
import type { AsyncSallyClient } from "../client.js";
import { PriceResult, TokenInfo } from "../../types.js";

export class AsyncPrices {
  private _c: AsyncSallyClient;
  private _lens: Contract;

  constructor(client: AsyncSallyClient) {
    this._c = client;
    this._lens = client.lensContract;
  }

  private _a(x: string): string {
    return getAddress(x);
  }

  async usd(token: string): Promise<PriceResult> {
    return PriceResult.fromRaw(await this._c.call(this._lens.getFunction("getUsdPrice"), [this._a(token)]));
  }

  async usdImpact(token: string): Promise<PriceResult> {
    return PriceResult.fromRaw(await this._c.call(this._lens.getFunction("getUsdPriceImpact"), [this._a(token)]));
  }

  async weth(token: string): Promise<PriceResult> {
    return PriceResult.fromRaw(await this._c.call(this._lens.getFunction("getWethPrice"), [this._a(token)]));
  }

  async spot(tokenIn: string, tokenOut: string): Promise<bigint> {
    return BigInt(await this._c.call(this._lens.getFunction("getSpotPrice"), [this._a(tokenIn), this._a(tokenOut)]));
  }

  async usdLiquidity(token: string, version: number | null = null): Promise<bigint> {
    const name = {
      null: "getUsdLiquidity",
      2: "getUsdLiquidityV2",
      3: "getUsdLiquidityV3",
      4: "getUsdLiquidityV4",
    }[version === null ? "null" : version];
    return BigInt(await this._c.call(this._lens.getFunction(name!), [this._a(token)]));
  }

  async tokenInfo(token: string, opts: { probeValue?: bigint | null } = {}): Promise<TokenInfo> {
    const { SafetyConfig } = await import("../../safety.js");
    const { ZERO } = await import("../../token.js");
    let probeValue = opts.probeValue ?? null;
    if (probeValue === null) probeValue = new SafetyConfig().probeValue;
    const raw = await this._lens.getFunction("getTokenInfos").staticCall(this._a(token), {
      from: ZERO,
      value: probeValue,
    });
    return TokenInfo.fromRaw(raw);
  }
}
