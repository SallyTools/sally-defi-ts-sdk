/** Wallet balance reads with live USD valuation (Lens via swap proxy). */

import { Contract, getAddress } from "ethers";
import type { SallyClient } from "../client.js";
import { WalletBalance } from "../types.js";

export class Wallet {
  private _c: SallyClient;
  private _lens: Contract;

  constructor(client: SallyClient) {
    this._c = client;
    this._lens = client.lensContract;
  }

  private _addrs(tokens: string[]): string[] {
    return tokens.map((t) => getAddress(t));
  }

  /** Balances + USD value for `tokens`. `getWalletBalance`. */
  async balances(wallet: string, tokens: string[]): Promise<WalletBalance[]> {
    const r = await this._c.call(this._lens.getFunction("getWalletBalance"), [getAddress(wallet), this._addrs(tokens)]);
    return [...r].map((x) => WalletBalance.fromRaw(x));
  }

  /** Same but the gas-lean variant. `getWalletBalanceRaw`. */
  async balancesRaw(wallet: string, tokens: string[]): Promise<WalletBalance[]> {
    const r = await this._c.call(this._lens.getFunction("getWalletBalanceRaw"), [getAddress(wallet), this._addrs(tokens)]);
    return [...r].map((x) => WalletBalance.fromRaw(x));
  }

  /** Sum of USD value across `tokens` (float, human units). */
  async totalUsd(wallet: string, tokens: string[]): Promise<number> {
    const bals = await this.balances(wallet, tokens);
    return bals.reduce((acc, b) => acc + b.usdValueFloat, 0);
  }
}
