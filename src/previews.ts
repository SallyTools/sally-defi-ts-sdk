/**
 * Transaction previews for sign-externally mode.
 *
 * A {@link TxPreview} is what you inspect before signing with your own wallet:
 * the fully-populated **unsigned** transaction, the ABI-decoded function + args,
 * the simulated on-chain result (`eth_call`, decoded per the ABI), the decoded
 * revert reason if it would fail, and the gas estimate. It answers "what happens
 * to my wallet if I broadcast this?" — without holding your key.
 */

import type { SwapPlan } from "./safety.js";

/** Inspectable, simulated, unsigned transaction. */
export class TxPreview {
  unsignedTx: Record<string, any>; // sign with your own wallet, then broadcastTransaction
  sender: string;
  to: string;
  function: string; // decoded function name
  args: Record<string, any>; // decoded named arguments
  value: bigint;
  simulatedReturn: any; // decoded eth_call result (null if it reverts)
  revert: string | null; // decoded revert reason if it would revert
  gas: bigint | null; // estimated gas (null if it reverts)

  constructor(opts: {
    unsignedTx: Record<string, any>;
    sender: string;
    to: string;
    function: string;
    args?: Record<string, any>;
    value?: bigint;
    simulatedReturn?: any;
    revert?: string | null;
    gas?: bigint | null;
  }) {
    this.unsignedTx = opts.unsignedTx;
    this.sender = opts.sender;
    this.to = opts.to;
    this.function = opts.function;
    this.args = opts.args ?? {};
    this.value = opts.value ?? 0n;
    this.simulatedReturn = opts.simulatedReturn ?? null;
    this.revert = opts.revert ?? null;
    this.gas = opts.gas ?? null;
  }

  get willRevert(): boolean {
    return this.revert !== null;
  }

  summary(): string {
    if (this.willRevert) {
      return `TxPreview(${this.function} -> WOULD REVERT: ${this.revert})`;
    }
    return (
      `TxPreview(${this.function} on ${this.to.slice(0, 10)}…  ` +
      `returns=${this.simulatedReturn}  gas~${this.gas}  value=${this.value})`
    );
  }
}

/**
 * A swap prepared for external signing.
 *
 * Inspect `plan` to see the wallet effect (expected output, min received, price
 * impact, honeypot/tax screen), then sign + broadcast the unsigned txs yourself —
 * `approveTx` first (if `needsApproval`), then `swapTx`.
 */
export class SwapBuild {
  plan: SwapPlan;
  swapTx: Record<string, any>; // unsigned executeHybridSwap
  approveTx: Record<string, any> | null; // unsigned ERC-20 approve (if needed)
  needsApproval: boolean;

  constructor(opts: {
    plan: SwapPlan;
    swapTx: Record<string, any>;
    approveTx?: Record<string, any> | null;
    needsApproval?: boolean;
  }) {
    this.plan = opts.plan;
    this.swapTx = opts.swapTx;
    this.approveTx = opts.approveTx ?? null;
    this.needsApproval = opts.needsApproval ?? false;
  }

  get isSafe(): boolean {
    return this.plan?.isSafe ?? false;
  }

  summary(): string {
    const appr = this.needsApproval ? " +approve" : "";
    return `SwapBuild(${this.plan.summary()}${appr})`;
  }
}
