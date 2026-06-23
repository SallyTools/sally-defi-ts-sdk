/** Async wallet balances. */

import { Contract, getAddress } from "ethers";
import type { AsyncSallyClient } from "../client.js";
import { WalletBalance } from "../../types.js";

export class AsyncWallet {
  private _c: AsyncSallyClient;
  private _lens: Contract;

  constructor(client: AsyncSallyClient) {
    this._c = client;
    this._lens = client.lensContract;
  }

  private _addrs(tokens: string[]): string[] {
    return tokens.map((t) => getAddress(t));
  }

  async balances(wallet: string, tokens: string[]): Promise<WalletBalance[]> {
    const r = await this._c.call(this._lens.getFunction("getWalletBalance"), [getAddress(wallet), this._addrs(tokens)]);
    return [...r].map((x) => WalletBalance.fromRaw(x));
  }

  async balancesRaw(wallet: string, tokens: string[]): Promise<WalletBalance[]> {
    const r = await this._c.call(this._lens.getFunction("getWalletBalanceRaw"), [getAddress(wallet), this._addrs(tokens)]);
    return [...r].map((x) => WalletBalance.fromRaw(x));
  }

  async totalUsd(wallet: string, tokens: string[]): Promise<number> {
    const bals = await this.balances(wallet, tokens);
    return bals.reduce((acc, b) => acc + b.usdValueFloat, 0);
  }
}
