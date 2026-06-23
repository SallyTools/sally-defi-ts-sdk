/**
 * Single source of truth loader.
 *
 * All addresses and ABIs come from the bundled `deployment.json` (addresses +
 * ABIs only, derived from the contracts' deployment artifact). Nothing is
 * hard-coded here — if the deployment changes, drop in a new JSON and everything
 * downstream follows.
 *
 * The `_guide` header of that file documents the v2.0.2 routing model:
 *
 * - The frontend (and this SDK) only ever calls the **two proxies**.
 * - Every *Lens* view is callable through the **SwapController proxy** via a
 *   read-only fallback, and every *Sidecar* view through the **LiquidityController
 *   proxy**. So we bind the Lens ABI to the swap-proxy address and the Sidecar ABI
 *   to the liq-proxy address — no separate Lens/Sidecar address needed at runtime.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export type AbiItem = Record<string, any>;
export type Abi = AbiItem[];

export const DEPLOYMENT_FILE = "deployment.json";

// Friendly chain aliases -> the key used inside the deployment JSON.
const CHAIN_ALIASES: Record<string, string> = {
  base: "base",
  "8453": "base",
  bsc: "bsc",
  binance: "bsc",
  bnb: "bsc",
  "56": "bsc",
};

let _rawCache: Record<string, any> | null = null;

/** Parse and cache the bundled deployment JSON. */
function raw(): Record<string, any> {
  if (_rawCache === null) {
    const path = fileURLToPath(new URL("./data/deployment.json", import.meta.url));
    _rawCache = JSON.parse(readFileSync(path, "utf-8")) as Record<string, any>;
  }
  return _rawCache;
}

/** Release tag of the bundled deployment, e.g. `v2.0.2`. */
export function release(): string {
  return raw()["_guide"]["release"];
}

/** Canonical chain keys present in the deployment (`base`, `bsc`). */
export function supportedChains(): string[] {
  return Object.keys(raw()["chains"]);
}

/** Map an alias / chain-id to the canonical deployment key. */
export function normalizeChain(chain: string | number): string {
  const key = CHAIN_ALIASES[String(chain).toLowerCase()];
  if (key === undefined) {
    const supported = [...new Set(Object.keys(CHAIN_ALIASES))].sort();
    throw new Error(`Unknown chain ${JSON.stringify(chain)}. Supported: ${JSON.stringify(supported)}`);
  }
  return key;
}

/** Raw deployment node for one chain. */
export function chain(chainKey: string | number): Record<string, any> {
  return raw()["chains"][normalizeChain(chainKey)];
}

export function chainId(chainKey: string | number): number {
  return Number(chain(chainKey)["chainId"]);
}

// --------------------------------------------------------------------------- //
// Addresses
// --------------------------------------------------------------------------- //
/**
 * All well-known addresses for a chain, checksummed by the caller.
 *
 * `lens` and `sidecar` map to the *proxy* addresses on purpose: in v2.0.2 their
 * views are served through the proxies via fallback. The dedicated Lens/Sidecar
 * addresses are exposed separately as `lens_direct` / `sidecar_direct` for the
 * rare case you want to bypass the proxy.
 */
export function addresses(chainKey: string | number): Record<string, string> {
  const c = chain(chainKey);
  const swapProxy: string = c["swapController"]["proxy"];
  const liqProxy: string = c["liquidityController"]["proxy"];
  const out: Record<string, string> = {
    swap: swapProxy,
    liquidity: liqProxy,
    lens: swapProxy, // Lens views via swap proxy fallback
    sidecar: liqProxy, // Sidecar views via liq proxy fallback
    treasury: c["treasury"],
    lens_direct: c["lens"]["address"],
    sidecar_direct: c["liquidityController"]["liqUtilsSidecar"],
    swap_impl: c["swapController"]["impl"],
    liquidity_impl: c["liquidityController"]["impl"],
  };
  if ("utilsV4" in c) {
    out["utils_v4"] = c["utilsV4"];
  }
  return out;
}

// --------------------------------------------------------------------------- //
// ABIs
// --------------------------------------------------------------------------- //
/**
 * Return the ABI for a logical component.
 *
 * Components: `swap`, `liquidity`, `lens`, `sidecar`, `treasury`.
 */
export function abi(chainKey: string | number, component: string): Abi {
  const c = chain(chainKey);
  switch (component) {
    case "swap":
      return c["swapController"]["abi"];
    case "liquidity":
      return c["liquidityController"]["abi"];
    case "lens":
      return c["lens"]["abi"];
    case "sidecar":
      return c["liquidityController"]["liqUtilsSidecarAbi"];
    case "treasury":
      return c["treasuryAbi"];
    default:
      throw new Error(`Unknown ABI component ${JSON.stringify(component)}`);
  }
}
