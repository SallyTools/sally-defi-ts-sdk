/** Async liquidity: core adds + position/pool/lock reads. */

import { Contract, getAddress } from "ethers";
import type { AsyncSallyClient } from "../client.js";
import { ZERO, isNative } from "../../token.js";
import {
  ClaimableFees,
  Lock,
  V2PoolState,
  V2Position,
  V3PoolState,
  V3Position,
  V4Position,
} from "../../types.js";

type Tx = Record<string, any>;

export class AsyncLiquidity {
  private _c: AsyncSallyClient;
  private _liq: Contract;
  private _side: Contract;

  constructor(client: AsyncSallyClient) {
    this._c = client;
    this._liq = client.liquidityContract;
    this._side = client.sidecarContract;
  }

  private _a(x: string): string {
    return getAddress(x);
  }

  async deadline(secs = 1200): Promise<number> {
    return Math.floor(Date.now() / 1000) + secs;
  }

  private async _approveAndValue(pairs: [string, bigint][]): Promise<bigint> {
    const spender = this._c.addresses["liquidity"];
    let value = 0n;
    for (const [token, amount] of pairs) {
      if (amount <= 0n) continue;
      if (isNative(token)) value += amount;
      else await this._c.token(token).ensureAllowance(spender, amount);
    }
    return value;
  }

  // -- adds -------------------------------------------------------------- //
  async addV2(
    dexId: number,
    tokenA: string,
    tokenB: string,
    amountA: bigint,
    amountB: bigint,
    opts: {
      amountAMin?: bigint;
      amountBMin?: bigint;
      lockDays?: number;
      referral?: string;
      deadline?: number | null;
      approve?: boolean;
      tx?: Tx;
    } = {},
  ): Promise<any> {
    tokenA = this._a(tokenA);
    tokenB = this._a(tokenB);
    const approve = opts.approve ?? true;
    const value = approve ? await this._approveAndValue([[tokenA, amountA], [tokenB, amountB]]) : 0n;
    const p = [
      dexId, tokenA, tokenB, amountA, amountB, opts.amountAMin ?? 0n, opts.amountBMin ?? 0n,
      opts.lockDays ?? 0, this._a(opts.referral ?? ZERO), opts.deadline ?? (await this.deadline()),
    ];
    return this._c.send(this._liq.getFunction("addLiquidityV2"), [p], { value, ...(opts.tx ?? {}) });
  }

  async addV3(
    dexId: number,
    token0: string,
    token1: string,
    fee: number,
    tickLower: number,
    tickUpper: number,
    amount0: bigint,
    amount1: bigint,
    opts: {
      amount0Min?: bigint;
      amount1Min?: bigint;
      lockDays?: number;
      referral?: string;
      deadline?: number | null;
      approve?: boolean;
      tx?: Tx;
    } = {},
  ): Promise<any> {
    token0 = this._a(token0);
    token1 = this._a(token1);
    const approve = opts.approve ?? true;
    const value = approve ? await this._approveAndValue([[token0, amount0], [token1, amount1]]) : 0n;
    const p = [
      dexId, token0, token1, fee, tickLower, tickUpper, amount0, amount1,
      opts.amount0Min ?? 0n, opts.amount1Min ?? 0n, opts.lockDays ?? 0, this._a(opts.referral ?? ZERO),
      opts.deadline ?? (await this.deadline()),
    ];
    return this._c.send(this._liq.getFunction("addLiquidityV3"), [p], { value, ...(opts.tx ?? {}) });
  }

  // -- claim / lock ------------------------------------------------------ //
  async claimFeesV3(npm: string, tokenId: bigint, recipient: string | null = null, tx: Tx = {}): Promise<any> {
    recipient = recipient ?? this._c.requireAddress();
    return this._c.send(this._liq.getFunction("claimFeesV3"), [this._a(npm), tokenId, this._a(recipient)], tx);
  }

  async massClaimFees(npms: string[], tokenIds: bigint[], outputToken: string, tx: Tx = {}): Promise<any> {
    return this._c.send(
      this._liq.getFunction("massClaimFees"),
      [npms.map((a) => this._a(a)), tokenIds, this._a(outputToken)],
      tx,
    );
  }

  async lockV3(npm: string, tokenId: bigint, lockDays: number, tx: Tx = {}): Promise<any> {
    return this._c.send(this._liq.getFunction("lockV3Position"), [this._a(npm), tokenId, lockDays], tx);
  }

  // -- reads ------------------------------------------------------------- //
  async positionsV2(wallet: string, pairs: string[]): Promise<V2Position[]> {
    const r = await this._c.call(this._side.getFunction("getV2Positions"), [this._a(wallet), pairs.map((p) => this._a(p))]);
    return [...r].map((x) => V2Position.fromRaw(x));
  }

  async positionsV3(wallet: string, start = 0, end = 0): Promise<V3Position[]> {
    const r = await this._c.call(this._side.getFunction("getV3Positions"), [this._a(wallet), start, end]);
    return [...r].map((x) => V3Position.fromRaw(x));
  }

  async positionsV4(wallet: string, start = 0, end = 0): Promise<V4Position[]> {
    const r = await this._c.call(this._side.getFunction("getV4Positions"), [this._a(wallet), start, end]);
    return [...r].map((x) => V4Position.fromRaw(x));
  }

  async poolStateV2(pair: string): Promise<V2PoolState> {
    return V2PoolState.fromRaw(await this._c.call(this._side.getFunction("getV2PoolState"), [this._a(pair)]));
  }

  async poolStateV3(pool: string): Promise<V3PoolState> {
    return V3PoolState.fromRaw(await this._c.call(this._side.getFunction("getV3PoolState"), [this._a(pool)]));
  }

  async locks(wallet: string): Promise<Lock[]> {
    const r = await this._c.call(this._side.getFunction("getLocks"), [this._a(wallet)]);
    return [...r].map((x) => Lock.fromRaw(x));
  }

  async claimableFees(npm: string, tokenId: bigint): Promise<ClaimableFees> {
    return ClaimableFees.fromRaw(await this._c.call(this._side.getFunction("getClaimableFees"), [this._a(npm), tokenId]));
  }

  async usdValue(token: string, amount: bigint): Promise<bigint> {
    return BigInt(await this._c.call(this._side.getFunction("usdValue"), [this._a(token), amount]));
  }

  async isPaused(): Promise<boolean> {
    return Boolean(await this._c.call(this._liq.getFunction("paused"), []));
  }

  async dexCount(version: number): Promise<number> {
    const name = { 2: "v2DexCount", 3: "v3DexCount", 4: "v4DexCount" }[version];
    return Number(await this._c.call(this._liq.getFunction(name!), []));
  }

  async dexes(version: number): Promise<any[][]> {
    const name = { 2: "v2Dexes", 3: "v3Dexes", 4: "v4Dexes" }[version];
    const n = await this.dexCount(version);
    const out: any[][] = [];
    for (let i = 0; i < n; i++) {
      const r = await this._c.call(this._liq.getFunction(name!), [i]);
      out.push([...r]);
    }
    return out;
  }
}
