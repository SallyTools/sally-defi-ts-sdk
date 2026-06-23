/**
 * Swap-safety configuration and the inspectable {@link SwapPlan}.
 *
 * The SDK never lets funds move on a route it has not (a) integrity-checked and
 * (b) — when possible — simulated end-to-end. {@link SwapPlan} is the artifact of
 * that work: the chosen route, every candidate it beat, the realized output from
 * an on-chain simulation, the slippage floor, price-impact and the honeypot/tax
 * probe. `execute` builds a plan, enforces {@link SafetyConfig}, sends, then
 * asserts the received balance actually grew by `minOut` (trust the chain).
 */

import type { SwapPath, TokenInfo } from "./types.js";

// Defaults aligned with mainstream SDKs (Uniswap interface / 1inch).
export const DEFAULT_SLIPPAGE_BPS = 50; // 0.5%
export const DEFAULT_DEADLINE_SECS = 1200; // 20 min
export const DEFAULT_PROBE_VALUE = 10n ** 16n; // 0.01 native, for the getTokenInfos honeypot probe

/** Tunable guard rails. Pass one to `new SallyClient(..., { safety })` or per call. */
export class SafetyConfig {
  readonly slippageBps: number;
  readonly deadlineSecs: number;
  // price impact (bps of expected-at-marginal-price)
  readonly priceImpactWarnBps: number;
  readonly priceImpactBlockBps: number;
  // transfer tax (bps), measured by the getTokenInfos round-trip probe
  readonly taxWarnBps: number;
  readonly taxBlockBps: number;
  // toggles
  readonly checkIntegrity: boolean;
  readonly checkHoneypot: boolean;
  readonly simulate: boolean;
  readonly balanceDeltaAssert: boolean;
  readonly probeValue: bigint;
  // approval: exact-amount by default (safer than infinite approve)
  readonly unlimitedApproval: boolean;

  constructor(opts: Partial<SafetyConfigFields> = {}) {
    this.slippageBps = opts.slippageBps ?? DEFAULT_SLIPPAGE_BPS;
    this.deadlineSecs = opts.deadlineSecs ?? DEFAULT_DEADLINE_SECS;
    this.priceImpactWarnBps = opts.priceImpactWarnBps ?? 500; // 5%  -> warning
    this.priceImpactBlockBps = opts.priceImpactBlockBps ?? 1500; // 15% -> hard block
    this.taxWarnBps = opts.taxWarnBps ?? 1000; // 10%
    this.taxBlockBps = opts.taxBlockBps ?? 5000; // 50%
    this.checkIntegrity = opts.checkIntegrity ?? true;
    this.checkHoneypot = opts.checkHoneypot ?? true;
    this.simulate = opts.simulate ?? true;
    this.balanceDeltaAssert = opts.balanceDeltaAssert ?? true;
    this.probeValue = opts.probeValue ?? DEFAULT_PROBE_VALUE;
    this.unlimitedApproval = opts.unlimitedApproval ?? false;
  }

  /** Return a copy with some fields overridden (mirrors dataclasses.replace). */
  replace(opts: Partial<SafetyConfigFields>): SafetyConfig {
    return new SafetyConfig({ ...this.fields(), ...opts });
  }

  private fields(): SafetyConfigFields {
    return {
      slippageBps: this.slippageBps,
      deadlineSecs: this.deadlineSecs,
      priceImpactWarnBps: this.priceImpactWarnBps,
      priceImpactBlockBps: this.priceImpactBlockBps,
      taxWarnBps: this.taxWarnBps,
      taxBlockBps: this.taxBlockBps,
      checkIntegrity: this.checkIntegrity,
      checkHoneypot: this.checkHoneypot,
      simulate: this.simulate,
      balanceDeltaAssert: this.balanceDeltaAssert,
      probeValue: this.probeValue,
      unlimitedApproval: this.unlimitedApproval,
    };
  }
}

export interface SafetyConfigFields {
  slippageBps: number;
  deadlineSecs: number;
  priceImpactWarnBps: number;
  priceImpactBlockBps: number;
  taxWarnBps: number;
  taxBlockBps: number;
  checkIntegrity: boolean;
  checkHoneypot: boolean;
  simulate: boolean;
  balanceDeltaAssert: boolean;
  probeValue: bigint;
  unlimitedApproval: boolean;
}

/** One quoted route plus its simulated realized output (null if it reverted). */
export class RouteCandidate {
  label: string;
  route: SwapPath;
  quotedOut: bigint;
  simulatedOut: bigint | null;
  integrityProblems: string[];

  constructor(label: string, route: SwapPath, quotedOut: bigint, simulatedOut: bigint | null = null, integrityProblems: string[] = []) {
    this.label = label;
    this.route = route;
    this.quotedOut = quotedOut;
    this.simulatedOut = simulatedOut;
    this.integrityProblems = integrityProblems;
  }

  get usable(): boolean {
    return this.integrityProblems.length === 0 && (this.simulatedOut === null || this.simulatedOut > 0n);
  }

  /** Ranking key: realized output if simulated, else the quote. */
  get score(): bigint {
    return this.simulatedOut !== null ? this.simulatedOut : this.quotedOut;
  }
}

/** A fully-vetted swap, ready to execute (or inspect/reject). */
export class SwapPlan {
  constructor(
    public tokenIn: string,
    public tokenOut: string,
    public amountIn: bigint,
    public route: SwapPath,
    public quotedOut: bigint,
    public simulatedOut: bigint | null,
    public minOut: bigint,
    public priceImpactBps: number | null,
    public tokenSafety: TokenInfo | null,
    public candidates: RouteCandidate[],
    public warnings: string[] = [],
    public blockReasons: string[] = [],
  ) {}

  get isSafe(): boolean {
    return this.blockReasons.length === 0;
  }

  /** Best available estimate of output (simulated if present, else quoted). */
  get expectedOut(): bigint {
    return this.simulatedOut !== null ? this.simulatedOut : this.quotedOut;
  }

  summary(): string {
    const sim = this.simulatedOut !== null ? `${this.simulatedOut}` : "n/a";
    return (
      `SwapPlan(${this.amountIn} ${this.tokenIn.slice(0, 8)}… -> ${this.tokenOut.slice(0, 8)}…  ` +
      `out~${this.expectedOut} sim=${sim} min=${this.minOut} ` +
      `impact=${this.priceImpactBps}bps steps=${this.route.stepCount} ` +
      `${this.isSafe ? "SAFE" : "BLOCKED:" + this.blockReasons.join(",")})`
    );
  }
}
