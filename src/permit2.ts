/**
 * Permit2 + EIP-2612 signature approvals.
 *
 * Two distinct things live here:
 *
 * - **EIP-2612** (`signPermit2612`) — the token-native `permit(owner,spender,
 *   value,nonce,deadline,v,r,s)`. Used by {@link Token.permit} so a swap can
 *   authorise the proxy with a *signature* instead of a separate `approve` tx, on
 *   tokens that support it (USDC, DAI-family wrappers, many others).
 *
 * - **Permit2** (`Permit2`, `0x000000000022D473030F116dDEE9F6B43aC78BA3`) —
 *   Uniswap's universal approval contract. Sally's controller uses it
 *   *internally* for the V4 PositionManager pull; user swaps do not require it.
 *
 * Both produce EIP-712 signatures via ethers; nothing is broadcast here.
 */

import { Contract, getAddress, Signature, type Signer } from "ethers";
import type { SallyClient } from "./client.js";

// Canonical Permit2, identical on every EVM chain (CREATE2).
export const PERMIT2_ADDRESS = "0x000000000022D473030F116dDEE9F6B43aC78BA3";
export const MAX_UINT160 = 2n ** 160n - 1n;
export const MAX_UINT48 = 2n ** 48n - 1n;

// --------------------------------------------------------------------------- //
// EIP-2612
// --------------------------------------------------------------------------- //
/** Sign an EIP-2612 `Permit` and return `[v, r, s]` (v number, r/s 0x-hex bytes32). */
export async function signPermit2612(
  account: Signer,
  opts: {
    token: string;
    tokenName: string;
    version: string;
    chainId: number;
    owner: string;
    spender: string;
    value: bigint;
    nonce: number;
    deadline: number;
  },
): Promise<[number, string, string]> {
  const domain = {
    name: opts.tokenName,
    version: opts.version,
    chainId: opts.chainId,
    verifyingContract: getAddress(opts.token),
  };
  const types = {
    Permit: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
      { name: "value", type: "uint256" },
      { name: "nonce", type: "uint256" },
      { name: "deadline", type: "uint256" },
    ],
  };
  const message = {
    owner: getAddress(opts.owner),
    spender: getAddress(opts.spender),
    value: opts.value,
    nonce: opts.nonce,
    deadline: opts.deadline,
  };
  const sig = await account.signTypedData(domain, types, message);
  const split = Signature.from(sig);
  return [split.v, split.r, split.s];
}

// --------------------------------------------------------------------------- //
// Permit2 (AllowanceTransfer — PermitSingle)
// --------------------------------------------------------------------------- //
/** Sign a Permit2 `PermitSingle` and return the 65-byte signature (0x-hex). */
export async function signPermitSingle(
  account: Signer,
  opts: {
    chainId: number;
    token: string;
    spender: string;
    amount: bigint;
    expiration: number | bigint;
    nonce: number | bigint;
    sigDeadline: number | bigint;
  },
): Promise<string> {
  const domain = {
    name: "Permit2",
    chainId: opts.chainId,
    verifyingContract: PERMIT2_ADDRESS,
  };
  const types = {
    PermitDetails: [
      { name: "token", type: "address" },
      { name: "amount", type: "uint160" },
      { name: "expiration", type: "uint48" },
      { name: "nonce", type: "uint48" },
    ],
    PermitSingle: [
      { name: "details", type: "PermitDetails" },
      { name: "spender", type: "address" },
      { name: "sigDeadline", type: "uint256" },
    ],
  };
  const message = {
    details: {
      token: getAddress(opts.token),
      amount: opts.amount,
      expiration: opts.expiration,
      nonce: opts.nonce,
    },
    spender: getAddress(opts.spender),
    sigDeadline: opts.sigDeadline,
  };
  return account.signTypedData(domain, types, message);
}

// Minimal Permit2 ABI for allowance reads + approve.
export const PERMIT2_ABI = [
  {
    name: "allowance", type: "function", stateMutability: "view",
    inputs: [
      { name: "user", type: "address" }, { name: "token", type: "address" },
      { name: "spender", type: "address" },
    ],
    outputs: [
      { name: "amount", type: "uint160" }, { name: "expiration", type: "uint48" },
      { name: "nonce", type: "uint48" },
    ],
  },
  {
    name: "approve", type: "function", stateMutability: "nonpayable",
    inputs: [
      { name: "token", type: "address" }, { name: "spender", type: "address" },
      { name: "amount", type: "uint160" }, { name: "expiration", type: "uint48" },
    ],
    outputs: [],
  },
] as const;

/** Thin helper around the canonical Permit2 contract for advanced flows. */
export class Permit2 {
  private _c: SallyClient;
  readonly address: string;
  readonly contract: Contract;

  constructor(client: SallyClient) {
    this._c = client;
    this.address = getAddress(PERMIT2_ADDRESS);
    this.contract = new Contract(this.address, PERMIT2_ABI as any, client.w3);
  }

  async allowance(owner: string, token: string, spender: string): Promise<[bigint, number, number]> {
    const r = await this.contract.allowance(getAddress(owner), getAddress(token), getAddress(spender));
    return [BigInt(r[0]), Number(r[1]), Number(r[2])];
  }

  /** On-chain `Permit2.approve` (after the token is approved to Permit2). */
  async approveToken(
    token: string,
    spender: string,
    amount: bigint = MAX_UINT160,
    expiration: bigint = MAX_UINT48,
    tx: Record<string, any> = {},
  ): Promise<any> {
    const fn = this.contract.getFunction("approve");
    return this._c.send(fn, [getAddress(token), getAddress(spender), amount, expiration], tx);
  }
}
