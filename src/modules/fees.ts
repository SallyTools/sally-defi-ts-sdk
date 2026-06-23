/**
 * Referral & batch-fee accounting (SwapController side).
 *
 * Both controllers track referral/batch fees independently. This namespace reads
 * and claims on the **swap** controller; the liquidity controller's equivalents
 * live on `client.liquidity` (`claimReferralFees` / `claimBatchFees`).
 */

import { Contract, getAddress } from "ethers";
import type { SallyClient } from "../client.js";
import { ReferralFeeTokens } from "../types.js";

export class Fees {
  private _c: SallyClient;
  private _swap: Contract;

  constructor(client: SallyClient) {
    this._c = client;
    this._swap = client.swapContract;
  }

  private _a(x: string): string {
    return getAddress(x);
  }

  // -- reads ------------------------------------------------------------- //
  async referralTokenCount(user: string): Promise<number> {
    return Number(await this._c.call(this._swap.getFunction("getReferralFeeTokenCount"), [this._a(user)]));
  }

  /**
   * Paged referral-fee balances. `getReferralFeeTokens(user, start, stop)`.
   *
   * `stop=0` auto-resolves to the current max index.
   */
  async referralTokens(user: string, start = 0, stop = 0): Promise<ReferralFeeTokens> {
    if (stop === 0) {
      stop = Math.max(await this.referralTokenCount(this._a(user)), 1);
    }
    const r = await this._c.call(this._swap.getFunction("getReferralFeeTokens"), [this._a(user), start, stop]);
    return ReferralFeeTokens.fromRaw(r);
  }

  async totalReferralOwed(user: string): Promise<bigint> {
    return BigInt(await this._c.call(this._swap.getFunction("totalReferralOwed"), [this._a(user)]));
  }

  async referralFee(user: string, token: string): Promise<bigint> {
    return BigInt(await this._c.call(this._swap.getFunction("referralFees"), [this._a(user), this._a(token)]));
  }

  async batchFee(token: string): Promise<bigint> {
    return BigInt(await this._c.call(this._swap.getFunction("batchFees"), [this._a(token)]));
  }

  async feeBasisPoints(): Promise<bigint> {
    return BigInt(await this._c.call(this._swap.getFunction("feeBasisPoints"), []));
  }

  async feeThreshold(): Promise<bigint> {
    return BigInt(await this._c.call(this._swap.getFunction("feeThreshold"), []));
  }

  /** Fee split for an amount. `getSwapFee(amount) -> [fee, net]`. */
  async swapFee(amount: bigint): Promise<[bigint, bigint]> {
    const r = await this._c.call(this._swap.getFunction("getSwapFee"), [amount]);
    return [BigInt(r[0]), BigInt(r[1])];
  }

  // -- claims ------------------------------------------------------------ //
  async claimReferral(tokens: string[], tx: Record<string, any> = {}): Promise<any> {
    return this._c.send(this._swap.getFunction("claimReferralFees"), [tokens.map((t) => this._a(t))], tx);
  }

  async claimBatch(tokens: string[], tx: Record<string, any> = {}): Promise<any> {
    return this._c.send(this._swap.getFunction("claimBatchFees"), [tokens.map((t) => this._a(t))], tx);
  }
}
