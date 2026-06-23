/**
 * Async Sally SDK — {@link AsyncSallyClient}.
 *
 * ```ts
 * import { AsyncSallyClient } from "sally-defi-ts-sdk/aio";
 * import { Base } from "sally-defi-ts-sdk";
 *
 * const sally = new AsyncSallyClient("base", "https://mainnet.base.org");
 * console.log((await sally.prices.usd(Base.USDC)).asFloat);
 * ```
 */

export { AsyncSallyClient } from "./client.js";
export type { AsyncSallyClientOptions } from "./client.js";
export { AsyncToken } from "./token.js";
export { AsyncPrices } from "./modules/prices.js";
export { AsyncSwap } from "./modules/swap.js";
export { AsyncWallet } from "./modules/wallet.js";
export { AsyncLiquidity } from "./modules/liquidity.js";
export { AsyncFees } from "./modules/fees.js";
