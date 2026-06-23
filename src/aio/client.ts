/**
 * Async entry point: {@link AsyncSallyClient}.
 *
 * Mirrors {@link SallyClient} on top of ethers' provider for non-blocking I/O.
 * Shares all pure machinery (deployment, types, safety, errors, permit signing)
 * with the sync client; only the network calls are awaited.
 *
 * In JS every network call is already async, so this client mainly differs from
 * the main one in that its candidate quoting/simulation fans out concurrently
 * (`Promise.all`), exactly like the Python `aio` client uses `asyncio.gather`.
 *
 * ```ts
 * import { AsyncSallyClient } from "sally-defi-ts-sdk/aio";
 * import { Base } from "sally-defi-ts-sdk";
 *
 * const sally = new AsyncSallyClient("base", RPC, { privateKey: "0x…" });
 * console.log((await sally.prices.usd(Base.USDC)).asFloat);
 * await sally.swap.execute(Base.WETH, Base.USDC, 10n ** 17n, { slippageBps: 50 });
 * ```
 */

import {
  Contract,
  HDNodeWallet,
  JsonRpcProvider,
  Network,
  Wallet,
  getAddress,
  type Signer,
} from "ethers";

import * as deployment from "../deployment.js";
import { SallyConfigError, SallyError, SallyRevert, wrapWeb3Error } from "../errors.js";
import { SafetyConfig } from "../safety.js";
import { AsyncToken } from "./token.js";
import { AsyncPrices } from "./modules/prices.js";
import { AsyncSwap } from "./modules/swap.js";
import { AsyncWallet } from "./modules/wallet.js";
import { AsyncLiquidity } from "./modules/liquidity.js";
import { AsyncFees } from "./modules/fees.js";

/** Minimal async mutex: serialize an async critical section. */
class AsyncMutex {
  private _chain: Promise<void> = Promise.resolve();
  async run<T>(fn: () => Promise<T>): Promise<T> {
    const prev = this._chain;
    let release!: () => void;
    this._chain = new Promise<void>((res) => (release = res));
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }
}

export interface AsyncSallyClientOptions {
  privateKey?: string | null;
  mnemonic?: string | null;
  accountIndex?: number;
  account?: Signer | null;
  address?: string | null;
  poa?: boolean | null;
  safety?: SafetyConfig | null;
  privateRpcUrl?: string | null;
  gasMultiplier?: number;
}

type Fn = any;

export class AsyncSallyClient {
  readonly chainKey: string;
  readonly chainId: number;
  safety: SafetyConfig;
  privateRpcUrl: string | null;
  private _privateW3: JsonRpcProvider | null = null;
  gasMultiplier: number;
  w3: JsonRpcProvider;
  account: Signer | null = null;
  private _sender: string | null = null;
  private _sendLock = new AsyncMutex();
  addresses: Record<string, string>;
  private _cache: Record<string, any> = {};

  constructor(chain: string | number = "base", rpcUrl?: string | null, opts: AsyncSallyClientOptions = {}) {
    this.chainKey = deployment.normalizeChain(chain);
    this.chainId = deployment.chainId(this.chainKey);
    this.safety = opts.safety ?? new SafetyConfig();
    this.privateRpcUrl = opts.privateRpcUrl ?? process.env.SALLY_PRIVATE_RPC_URL ?? null;
    this.gasMultiplier = opts.gasMultiplier ?? 1.25;

    rpcUrl = rpcUrl ?? process.env.SALLY_RPC_URL ?? null;
    if (!rpcUrl) {
      throw new SallyConfigError("No rpcUrl given and SALLY_RPC_URL is unset.");
    }
    const network = Network.from(this.chainId);
    this.w3 = new JsonRpcProvider(rpcUrl, network, { staticNetwork: network });

    void (opts.poa ?? this.chainKey === "bsc");

    const key = opts.privateKey ?? process.env.SALLY_PRIVATE_KEY ?? null;
    const phrase = opts.mnemonic ?? process.env.SALLY_MNEMONIC ?? null;
    if (opts.account != null) {
      this.account = opts.account;
    } else if (key) {
      this.account = new Wallet(key);
    } else if (phrase) {
      const idx = opts.accountIndex ?? 0;
      this.account = HDNodeWallet.fromPhrase(phrase, undefined, `m/44'/60'/0'/0/${idx}`);
    }
    this._sender = this.account
      ? getAddress((this.account as any).address)
      : opts.address
        ? getAddress(opts.address)
        : null;

    this.addresses = Object.fromEntries(
      Object.entries(deployment.addresses(this.chainKey)).map(([k, v]) => [
        k,
        v.startsWith("0x") ? getAddress(v) : v,
      ]),
    );
  }

  // -- identity ---------------------------------------------------------- //
  async isConnected(): Promise<boolean> {
    try {
      await this.w3.getBlockNumber();
      return true;
    } catch {
      return false;
    }
  }

  get address(): string | null {
    return this._sender;
  }

  get canSign(): boolean {
    return this.account !== null;
  }

  requireAddress(): string {
    if (!this._sender) {
      throw new SallyConfigError("This action needs a sender (privateKey=…, mnemonic=…, or address='0x…').");
    }
    return this._sender;
  }

  requireSigner(): Signer {
    if (this.account === null) {
      throw new SallyConfigError("This action signs a tx and needs a key (privateKey=… or mnemonic=…).");
    }
    return this.account;
  }

  // -- contracts --------------------------------------------------------- //
  private _contract(address: string, component: string): Contract {
    return new Contract(getAddress(address), deployment.abi(this.chainKey, component) as any, this.w3);
  }

  private _cached<T>(key: string, make: () => T): T {
    if (!(key in this._cache)) this._cache[key] = make();
    return this._cache[key];
  }

  get swapContract(): Contract {
    return this._cached("swapContract", () => this._contract(this.addresses["swap"], "swap"));
  }
  get liquidityContract(): Contract {
    return this._cached("liquidityContract", () => this._contract(this.addresses["liquidity"], "liquidity"));
  }
  get lensContract(): Contract {
    return this._cached("lensContract", () => this._contract(this.addresses["lens"], "lens"));
  }
  get sidecarContract(): Contract {
    return this._cached("sidecarContract", () => this._contract(this.addresses["sidecar"], "sidecar"));
  }

  token(address: string): AsyncToken {
    return new AsyncToken(this, address);
  }

  // -- call / send ------------------------------------------------------- //
  async call(fn: Fn, args: any[] = [], opts: { value?: bigint; sender?: string | null } = {}): Promise<any> {
    const overrides: Record<string, any> = {};
    if (opts.value) overrides.value = opts.value;
    const sender = opts.sender ?? this.address;
    if (sender) overrides.from = sender;
    try {
      return await fn.staticCall(...args, overrides);
    } catch (exc) {
      throw wrapWeb3Error(this.chainKey, exc);
    }
  }

  async buildTx(fn: Fn, args: any[] = [], opts: { value?: bigint; gas?: bigint | null } = {}): Promise<Record<string, any>> {
    const sender = this.requireAddress();
    const overrides: Record<string, any> = { from: sender };
    if (opts.value) overrides.value = opts.value;
    let tx: Record<string, any>;
    try {
      tx = { ...(await fn.populateTransaction(...args, overrides)) };
    } catch (exc) {
      throw wrapWeb3Error(this.chainKey, exc);
    }
    tx.nonce = await this.w3.getTransactionCount(sender, "pending");
    tx.chainId = this.chainId;
    if (opts.value) tx.value = opts.value;
    const latest = await this.w3.getBlock("latest");
    const feeData = await this.w3.getFeeData();
    if (latest && latest.baseFeePerGas != null) {
      let tip = feeData.maxPriorityFeePerGas;
      if (tip == null) tip = 1_000_000_000n;
      tx.maxPriorityFeePerGas = tip;
      tx.maxFeePerGas = tip + 2n * latest.baseFeePerGas;
      tx.type = 2;
      delete tx.gasPrice;
    } else {
      tx.gasPrice = feeData.gasPrice ?? 0n;
      tx.type = 0;
    }
    let gas = opts.gas ?? null;
    if (gas !== null) {
      tx.gasLimit = gas;
    } else {
      const overrides2: Record<string, any> = { from: sender };
      if (opts.value) overrides2.value = opts.value;
      let est = BigInt(await fn.estimateGas(...args, overrides2));
      if (this.gasMultiplier && this.gasMultiplier !== 1.0) {
        est = (est * BigInt(Math.round(this.gasMultiplier * 1000))) / 1000n;
      }
      tx.gasLimit = est;
    }
    delete tx.gas;
    return tx;
  }

  async send(
    fn: Fn,
    args: any[] = [],
    opts: {
      value?: bigint;
      gas?: bigint | null;
      wait?: boolean;
      simulate?: boolean;
      private?: boolean | null;
      timeout?: number;
      buildOnly?: boolean;
    } = {},
  ): Promise<any> {
    const value = opts.value ?? 0n;
    const wait = opts.wait ?? true;
    const simulate = opts.simulate ?? true;
    const timeout = opts.timeout ?? 180;

    if (simulate) {
      await this.call(fn, args, { value, sender: this.address });
    }
    if (opts.buildOnly) {
      return this.buildTx(fn, args, { value, gas: opts.gas ?? null });
    }

    const account = this.requireSigner();
    const usePrivate = opts.private == null ? this.privateRpcUrl !== null : opts.private;
    const txh: string = await this._sendLock.run(async () => {
      const tx = await this.buildTx(fn, args, { value, gas: opts.gas ?? null });
      const raw = await account.signTransaction(tx as any);
      if (usePrivate) return this._broadcastPrivate(raw);
      const resp = await this.w3.broadcastTransaction(raw);
      return resp.hash;
    });
    if (!wait) return txh;

    let receipt;
    try {
      receipt = await this.w3.waitForTransaction(txh, 1, timeout * 1000);
    } catch {
      receipt = null;
    }
    if (receipt === null) {
      const where = usePrivate ? "private relay" : "public mempool";
      throw new SallyError(
        `tx ${txh} not mined within ${timeout}s via ${where}. It may have been ` +
          `dropped/not included — check the hash before resubmitting.`,
      );
    }
    if (receipt.status !== 1) {
      throw new SallyRevert("Error", [], null, `tx ${txh} reverted on-chain`);
    }
    return receipt;
  }

  private async _broadcastPrivate(rawTx: string): Promise<string> {
    if (!this.privateRpcUrl) {
      throw new SallyConfigError("private=true but no privateRpcUrl configured.");
    }
    if (this._privateW3 === null) {
      this._privateW3 = new JsonRpcProvider(this.privateRpcUrl, Network.from(this.chainId), {
        staticNetwork: Network.from(this.chainId),
      });
    }
    const resp = await this._privateW3.broadcastTransaction(rawTx);
    return resp.hash;
  }

  // -- namespaces -------------------------------------------------------- //
  get prices(): AsyncPrices {
    return this._cached("prices", () => new AsyncPrices(this));
  }
  get swap(): AsyncSwap {
    return this._cached("swap", () => new AsyncSwap(this));
  }
  get wallet(): AsyncWallet {
    return this._cached("wallet", () => new AsyncWallet(this));
  }
  get liquidity(): AsyncLiquidity {
    return this._cached("liquidity", () => new AsyncLiquidity(this));
  }
  get fees(): AsyncFees {
    return this._cached("fees", () => new AsyncFees(this));
  }

  toString(): string {
    const who = this.address ?? "read-only";
    return `<AsyncSallyClient chain=${this.chainKey} id=${this.chainId} signer=${who}>`;
  }
}
