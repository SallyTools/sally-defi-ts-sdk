/** Async ERC-20 helper (mirror of {@link Token}). */

import { Contract, getAddress } from "ethers";
import type { AsyncSallyClient } from "./client.js";
import { ERC20_ABI, MAX_UINT256, TokenAmount } from "../token.js";

export class AsyncToken {
  readonly client: AsyncSallyClient;
  readonly address: string;
  readonly contract: Contract;
  private _decimals: number | null = null;

  constructor(client: AsyncSallyClient, address: string) {
    this.client = client;
    this.address = getAddress(address);
    this.contract = new Contract(this.address, ERC20_ABI as any, client.w3);
  }

  async decimals(): Promise<number> {
    if (this._decimals === null) {
      this._decimals = Number(await this.contract.decimals());
    }
    return this._decimals;
  }

  async symbol(): Promise<string> {
    try {
      return await this.contract.symbol();
    } catch {
      return "?";
    }
  }

  async balanceOf(owner: string): Promise<bigint> {
    return BigInt(await this.contract.balanceOf(getAddress(owner)));
  }

  async allowance(owner: string, spender: string): Promise<bigint> {
    return BigInt(await this.contract.allowance(getAddress(owner), getAddress(spender)));
  }

  async toRaw(human: string | number | bigint): Promise<bigint> {
    return TokenAmount.fromHuman(human, await this.decimals()).raw;
  }

  async approve(spender: string, amount: bigint = MAX_UINT256, tx: Record<string, any> = {}): Promise<any> {
    const fn = this.contract.getFunction("approve");
    return this.client.send(fn, [getAddress(spender), amount], tx);
  }

  /** Approve exactly `amount` if the current allowance is insufficient. */
  async ensureAllowance(spender: string, amount: bigint, tx: Record<string, any> = {}): Promise<any> {
    const owner = this.client.requireAddress();
    if ((await this.allowance(owner, spender)) >= amount) {
      return null;
    }
    return this.approve(spender, amount, tx);
  }
}
