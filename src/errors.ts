/**
 * Typed errors and on-chain revert decoding.
 *
 * ethers surfaces a reverting call as a `CALL_EXCEPTION` carrying the raw revert
 * `data` (4-byte selector + payload) but does not always decode custom Solidity
 * errors against an ABI it doesn't know. We build a `selector -> error-ABI` table
 * from every Sally ABI so a revert turns into a readable {@link SallyRevert} with
 * the error name and decoded args instead of an opaque hex blob.
 */

import { AbiCoder, ErrorFragment } from "ethers";
import * as deployment from "./deployment.js";

export class SallyError extends Error {
  constructor(message?: string) {
    super(message);
    this.name = "SallyError";
  }
}

/** Bad/missing configuration (no signer, unknown chain, …). */
export class SallyConfigError extends SallyError {
  constructor(message?: string) {
    super(message);
    this.name = "SallyConfigError";
  }
}

/**
 * A swap route failed an integrity check (mismatched/wrong-pool path).
 *
 * Raised *before* any funds move when a quoted route would send tokens through a
 * path that does not start at `tokenIn` / end at `tokenOut` or whose hops do not
 * chain — i.e. the guard against funds landing in the wrong pool.
 */
export class SallyRouteError extends SallyError {
  constructor(message?: string) {
    super(message);
    this.name = "SallyRouteError";
  }
}

/**
 * A safety preflight blocked the swap (honeypot, excessive tax, impact).
 */
export class SallySafetyError extends SallyError {
  readonly reasons: string[];

  constructor(message: string, reasons: string[] | null = null) {
    super(message);
    this.name = "SallySafetyError";
    this.reasons = reasons ?? [];
  }
}

/**
 * An on-chain call/transaction reverted.
 *
 * Public fields mirror the Python `SallyRevert` 1:1:
 *  - `name`: decoded custom-error name (or `Error` / `Panic` / `"SallyRevert"`
 *    when unknown — Python uses `None` there; JS keeps a string for branding).
 *  - `argsDecoded`: decoded error arguments (Python `args_decoded`).
 *  - `selector`: the 4-byte selector hex.
 *  - `message`: the raw `Error(string)` / panic message (Python `.message`).
 *
 * `toString()` produces Python's `str(exc)` form: `"<name>: <detail>"`.
 */
export class SallyRevert extends SallyError {
  readonly argsDecoded: readonly any[];
  readonly selector: string | null;
  private readonly _label: string;

  constructor(
    name: string | null,
    args: readonly any[] = [],
    selector: string | null = null,
    message: string | null = null,
  ) {
    // Error.message holds the raw revert message (Python `.message`), or "".
    super(message ?? "");
    // Python sets `self.name` to the decoded error name; keep a string for JS.
    this.name = name ?? "SallyRevert";
    this.argsDecoded = args;
    this.selector = selector;
    this._label = name || "revert";
  }

  override toString(): string {
    const detail = this.message ? this.message : this.argsDecoded.length ? formatArgs(this.argsDecoded) : "";
    return `${this._label}${detail ? ": " + detail : ""}`;
  }
}

function formatArgs(args: readonly any[]): string {
  return `(${args.map((a) => (typeof a === "bigint" ? a.toString() : String(a))).join(", ")})`;
}

// Standard selectors defined by Solidity itself.
const ERROR_STRING = "0x08c379a0"; // Error(string)
const PANIC = "0x4e487b71"; // Panic(uint256)

const PANIC_CODES: Record<number, string> = {
  0x01: "assert(false)",
  0x11: "arithmetic overflow/underflow",
  0x12: "division or modulo by zero",
  0x21: "invalid enum conversion",
  0x22: "incorrectly encoded storage byte array",
  0x31: "pop on empty array",
  0x32: "array index out of bounds",
  0x41: "out of memory",
  0x51: "call to invalid internal function",
};

const _tableCache = new Map<string, Map<string, Record<string, any>>>();

/** Map `0x<selector>` -> error ABI across all components of a chain. */
function selectorTable(chainKey: string): Map<string, Record<string, any>> {
  const cached = _tableCache.get(chainKey);
  if (cached) return cached;
  const table = new Map<string, Record<string, any>>();
  for (const component of ["swap", "liquidity", "lens", "sidecar", "treasury"]) {
    for (const item of deployment.abi(chainKey, component)) {
      if (item["type"] !== "error") continue;
      let sel: string;
      try {
        sel = ErrorFragment.from(item).selector.toLowerCase();
      } catch {
        continue;
      }
      if (!table.has(sel)) table.set(sel, item);
    }
  }
  _tableCache.set(chainKey, table);
  return table;
}

const coder = AbiCoder.defaultAbiCoder();

/** Turn raw revert `data` (0x-hex) into a typed {@link SallyRevert}. */
export function decodeRevert(chainKey: string, data: string | null | undefined): SallyRevert {
  if (!data || !data.startsWith("0x") || data.length < 10) {
    return new SallyRevert(null, [], data ?? null);
  }

  const selector = data.slice(0, 10).toLowerCase();
  const payload = "0x" + data.slice(10);

  if (selector === ERROR_STRING) {
    let msg: string | null = null;
    try {
      msg = String(coder.decode(["string"], payload)[0]);
    } catch {
      msg = null;
    }
    return new SallyRevert("Error", [], selector, msg);
  }

  if (selector === PANIC) {
    let msg: string | null = null;
    try {
      const code = Number(coder.decode(["uint256"], payload)[0]);
      msg = PANIC_CODES[code] ?? `panic 0x${code.toString(16).padStart(2, "0")}`;
    } catch {
      msg = null;
    }
    return new SallyRevert("Panic", [], selector, msg);
  }

  const err = selectorTable(chainKey).get(selector);
  if (err !== undefined) {
    const types = (err["inputs"] ?? []).map((i: Record<string, any>) => i["type"]);
    let args: any[] = [];
    if (types.length) {
      try {
        args = [...coder.decode(types, payload)];
      } catch {
        args = [];
      }
    }
    return new SallyRevert(err["name"], args, selector);
  }

  return new SallyRevert(null, [], selector);
}

/** Extract raw revert data (0x-hex) from the many shapes ethers throws. */
function extractRevertData(exc: any): string | null {
  if (exc == null) return null;
  const candidates = [
    exc.data,
    exc.info?.error?.data,
    exc.error?.data,
    exc.error?.error?.data,
    exc.revert?.data,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.startsWith("0x")) return c;
  }
  return null;
}

/** Convert an ethers contract error into a {@link SallyRevert} if possible. */
export function wrapWeb3Error(chainKey: string, exc: any): SallyError {
  const data = extractRevertData(exc);
  if (data) {
    return decodeRevert(chainKey, data);
  }
  // CALL_EXCEPTION without decodable data, or a plain require-string revert.
  const code = exc?.code;
  if (code === "CALL_EXCEPTION") {
    const msg = exc?.reason ?? exc?.shortMessage ?? exc?.message ?? String(exc);
    return new SallyRevert("Error", [], null, msg);
  }
  return new SallyError(exc?.message ?? String(exc));
}
