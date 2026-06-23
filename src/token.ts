/**
 * ERC-20 helpers: metadata, balances, approvals and human <-> raw amounts.
 *
 * Anything with non-18 decimals (USDC = 6, WBTC = 8) needs explicit scaling.
 * {@link TokenAmount} carries the decimals with the value so you never multiply
 * by the wrong power.
 */

import { Contract, getAddress } from "ethers";
import type { SallyClient } from "./client.js";

// The native gas token sentinel used across DeFi for ETH/BNB.
export const NATIVE = "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE";
export const ZERO = "0x0000000000000000000000000000000000000000";
export const MAX_UINT256 = 2n ** 256n - 1n;

// Minimal ERC-20 ABI — enough for reads + approve.
export const ERC20_ABI = [
  { name: "name", type: "function", stateMutability: "view", inputs: [], outputs: [{ type: "string" }] },
  { name: "symbol", type: "function", stateMutability: "view", inputs: [], outputs: [{ type: "string" }] },
  { name: "decimals", type: "function", stateMutability: "view", inputs: [], outputs: [{ type: "uint8" }] },
  { name: "totalSupply", type: "function", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { name: "balanceOf", type: "function", stateMutability: "view", inputs: [{ name: "a", type: "address" }], outputs: [{ type: "uint256" }] },
  { name: "allowance", type: "function", stateMutability: "view", inputs: [{ name: "o", type: "address" }, { name: "s", type: "address" }], outputs: [{ type: "uint256" }] },
  { name: "approve", type: "function", stateMutability: "nonpayable", inputs: [{ name: "s", type: "address" }, { name: "v", type: "uint256" }], outputs: [{ type: "bool" }] },
  { name: "transfer", type: "function", stateMutability: "nonpayable", inputs: [{ name: "t", type: "address" }, { name: "v", type: "uint256" }], outputs: [{ type: "bool" }] },
  // EIP-2612
  { name: "nonces", type: "function", stateMutability: "view", inputs: [{ name: "o", type: "address" }], outputs: [{ type: "uint256" }] },
  { name: "DOMAIN_SEPARATOR", type: "function", stateMutability: "view", inputs: [], outputs: [{ type: "bytes32" }] },
  { name: "version", type: "function", stateMutability: "view", inputs: [], outputs: [{ type: "string" }] },
  {
    name: "permit", type: "function", stateMutability: "nonpayable", inputs: [
      { name: "owner", type: "address" }, { name: "spender", type: "address" },
      { name: "value", type: "uint256" }, { name: "deadline", type: "uint256" },
      { name: "v", type: "uint8" }, { name: "r", type: "bytes32" }, { name: "s", type: "bytes32" },
    ], outputs: [],
  },
] as const;

export function isNative(address: string): boolean {
  return address.toLowerCase() === NATIVE.toLowerCase() || address.toLowerCase() === ZERO.toLowerCase();
}

/**
 * Convert a human amount to raw base units. Sub-unit precision is truncated
 * toward zero (e.g. `0.0000001` of a 6-decimal token -> `0` raw), matching
 * Python's `int()` semantics.
 */
export function humanToRaw(amount: string | number | bigint, decimals: number): bigint {
  if (typeof amount === "bigint") return amount * 10n ** BigInt(decimals);
  let s = typeof amount === "number" ? numberToPlainString(amount) : String(amount).trim();
  let neg = false;
  if (s.startsWith("-")) {
    neg = true;
    s = s.slice(1);
  } else if (s.startsWith("+")) {
    s = s.slice(1);
  }
  let [intPart, fracPart = ""] = s.split(".");
  if (intPart === "") intPart = "0";
  // Truncate toward zero: keep at most `decimals` fractional digits.
  fracPart = fracPart.slice(0, decimals).padEnd(decimals, "0");
  const combined = `${intPart}${fracPart}`.replace(/^0+(?=\d)/, "");
  let result = BigInt(combined || "0");
  if (neg) result = -result;
  return result;
}

/** Render `number` without scientific notation so BigInt parsing is exact. */
function numberToPlainString(n: number): string {
  if (Number.isInteger(n)) return n.toFixed(0);
  const s = String(n);
  if (!/e/i.test(s)) return s;
  // Expand exponent notation (e.g. 1e-7) into plain decimal.
  const [mantissa, expRaw] = s.split(/e/i);
  const exp = Number(expRaw);
  const sign = mantissa.startsWith("-") ? "-" : "";
  const digits = mantissa.replace("-", "").replace(".", "");
  const pointIdx = (mantissa.replace("-", "").indexOf(".") === -1)
    ? mantissa.replace("-", "").length
    : mantissa.replace("-", "").indexOf(".");
  let newPoint = pointIdx + exp;
  if (newPoint <= 0) {
    return `${sign}0.${"0".repeat(-newPoint)}${digits}`;
  }
  if (newPoint >= digits.length) {
    return `${sign}${digits}${"0".repeat(newPoint - digits.length)}`;
  }
  return `${sign}${digits.slice(0, newPoint)}.${digits.slice(newPoint)}`;
}

/** Convert raw base units back to a human float. */
export function rawToHuman(raw: bigint, decimals: number): number {
  return Number(raw) / 10 ** decimals;
}

/**
 * A token amount that knows its own decimals.
 *
 * `TokenAmount.fromHuman("1.5", 6).raw`  ->  1500000n  (1.5 USDC)
 */
export class TokenAmount {
  constructor(public readonly raw: bigint, public readonly decimals: number) {}

  static fromHuman(amount: string | number | bigint, decimals: number): TokenAmount {
    return new TokenAmount(humanToRaw(amount, decimals), decimals);
  }

  get human(): number {
    return rawToHuman(this.raw, this.decimals);
  }

  toBigInt(): bigint {
    return this.raw;
  }
}

/** A live ERC-20 bound to a client. Metadata is fetched lazily and cached. */
export class Token {
  readonly client: SallyClient;
  readonly address: string;
  readonly contract: Contract;
  private _decimals: number | null = null;
  private _symbol: string | null = null;

  constructor(client: SallyClient, address: string) {
    this.client = client;
    this.address = getAddress(address);
    this.contract = new Contract(this.address, ERC20_ABI as any, client.w3);
  }

  // -- metadata --------------------------------------------------------- //
  async decimals(): Promise<number> {
    if (this._decimals === null) {
      this._decimals = Number(await this.contract.decimals());
    }
    return this._decimals;
  }

  async symbol(): Promise<string> {
    if (this._symbol === null) {
      try {
        this._symbol = await this.contract.symbol();
      } catch {
        this._symbol = "?";
      }
    }
    return this._symbol!;
  }

  // -- reads ------------------------------------------------------------ //
  async balanceOf(owner: string): Promise<bigint> {
    return BigInt(await this.contract.balanceOf(getAddress(owner)));
  }

  async allowance(owner: string, spender: string): Promise<bigint> {
    return BigInt(await this.contract.allowance(getAddress(owner), getAddress(spender)));
  }

  async toRaw(human: string | number | bigint): Promise<bigint> {
    return TokenAmount.fromHuman(human, await this.decimals()).raw;
  }

  async toHuman(raw: bigint): Promise<number> {
    return rawToHuman(raw, await this.decimals());
  }

  // -- writes ----------------------------------------------------------- //
  /** Approve `spender` (defaults to unlimited). Returns a receipt. */
  async approve(spender: string, amount: bigint = MAX_UINT256, tx: Record<string, any> = {}): Promise<any> {
    const fn = this.contract.getFunction("approve");
    return this.client.send(fn, [getAddress(spender), amount], tx);
  }

  /** Unsigned ERC-20 approve tx (for sign-externally mode). */
  async buildApprove(spender: string, amount: bigint = MAX_UINT256): Promise<Record<string, any>> {
    const fn = this.contract.getFunction("approve");
    return this.client.send(fn, [getAddress(spender), amount], { simulate: false, buildOnly: true });
  }

  /**
   * Approve only if the current allowance is insufficient (idempotent).
   *
   * Approves exactly `amount` (pass `MAX_UINT256` for unlimited) — never silently
   * escalates to infinite.
   */
  async ensureAllowance(spender: string, amount: bigint, tx: Record<string, any> = {}): Promise<any> {
    const owner = this.client.requireAddress();
    if ((await this.allowance(owner, spender)) >= amount) {
      return null;
    }
    return this.approve(spender, amount, tx);
  }

  // -- EIP-2612 permit -------------------------------------------------- //
  /** True if the token exposes EIP-2612 `nonces` + `DOMAIN_SEPARATOR`. */
  async supportsPermit(): Promise<boolean> {
    try {
      await this.contract.nonces(ZERO);
      await this.contract.DOMAIN_SEPARATOR();
      return true;
    } catch {
      return false;
    }
  }

  private async _permitVersion(): Promise<string> {
    try {
      return String(await this.contract.version());
    } catch {
      return "1";
    }
  }

  /**
   * Set an allowance via an EIP-2612 signature (one `permit` tx, no approve).
   *
   * `value` is required (pass `MAX_UINT256` explicitly for unlimited) so an
   * infinite allowance is never granted by accident. Requires the client's signer
   * to own the tokens. Returns the receipt.
   */
  async permit(
    spender: string,
    value: bigint,
    opts: { deadline?: number; tx?: Record<string, any> } = {},
  ): Promise<any> {
    const { signPermit2612 } = await import("./permit2.js");

    const owner = this.client.requireAddress();
    const account = this.client.account;
    if (account === null) throw new Error("permit requires a signer");
    spender = getAddress(spender);
    let deadline = opts.deadline;
    if (deadline === undefined) {
      const block = await this.client.w3.getBlock("latest");
      deadline = Number(block!.timestamp) + 1200;
    }
    const nonce = Number(await this.contract.nonces(owner));
    const name = await this.contract.name();
    const [v, r, s] = await signPermit2612(account, {
      token: this.address,
      tokenName: name,
      version: await this._permitVersion(),
      chainId: this.client.chainId,
      owner,
      spender,
      value,
      nonce,
      deadline,
    });
    const fn = this.contract.getFunction("permit");
    return this.client.send(fn, [owner, spender, value, deadline, v, r, s], opts.tx ?? {});
  }
}
