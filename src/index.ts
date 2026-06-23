/**
 * Sally DeFi SDK — one client for CrossHybrid swaps & liquidity on Base + BSC.
 *
 * Fully on-chain: every read (prices, routes, positions, balances, honeypot
 * screen) is a direct `eth_call` to the contracts. No Sally API, no Graph Node /
 * subgraph, no indexer, no backend — the only thing in the data path is your RPC
 * and the chain.
 *
 * Quickstart:
 * ```ts
 * import { SallyClient, Base } from "sally-defi-ts-sdk";
 * const sally = new SallyClient("base", "https://mainnet.base.org");
 * (await sally.prices.usd(Base.USDC)).asFloat;          // display price
 * const quote = await sally.swap.quote(Base.WETH, Base.USDC, 10n ** 18n);
 * quote.estimatedAmountOut;
 * ```
 *
 * To send transactions, give the client a signer:
 * ```ts
 * const sally = new SallyClient("base", RPC, { privateKey: "0x…" });
 * await sally.swap.execute(Base.WETH, Base.USDC, 10n ** 17n, { slippageBps: 50 });
 * ```
 *
 * Everything reads from the bundled `deployment.json` (addresses + ABIs only,
 * derived from the contracts' deployment artifact). Addresses/ABIs are never
 * hard-coded.
 */

export const __version__ = "2.0.2";

import * as constants from "./constants.js";
import * as deployment from "./deployment.js";

export { constants, deployment };

export { SallyClient } from "./client.js";
export type { SallyClientOptions } from "./client.js";
export {
  SallyConfigError,
  SallyError,
  SallyRevert,
  SallyRouteError,
  SallySafetyError,
  decodeRevert,
  wrapWeb3Error,
} from "./errors.js";
export { PERMIT2_ADDRESS, Permit2, signPermit2612, signPermitSingle } from "./permit2.js";
export { SwapBuild, TxPreview } from "./previews.js";
export { RouteCandidate, SafetyConfig, SwapPlan } from "./safety.js";
export type { SafetyConfigFields } from "./safety.js";
export {
  ERC20_ABI,
  MAX_UINT256,
  NATIVE,
  Token,
  TokenAmount,
  ZERO,
  humanToRaw,
  isNative,
  rawToHuman,
} from "./token.js";
export {
  ClaimableFees,
  Lock,
  LockKind,
  PoolVersion,
  PriceResult,
  ReferralFeeTokens,
  SwapPath,
  SwapStep,
  TokenInfo,
  V2PoolState,
  V2Position,
  V3PoolState,
  V3Position,
  V4PoolState,
  V4Position,
  WalletBalance,
} from "./types.js";

// Convenience re-exports of the well-known token tables.
export { Base, Bsc, NATIVE_TOKEN, PrivateRelays, ZERO_ADDRESS } from "./constants.js";

// Module namespace classes (so callers can type their handles if they wish).
export { Prices } from "./modules/prices.js";
export { Swap } from "./modules/swap.js";
export { Wallet } from "./modules/wallet.js";
export { Liquidity } from "./modules/liquidity.js";
export { Fees } from "./modules/fees.js";
export type { ExecuteOptions } from "./modules/swap.js";
