/**
 * Well-known token addresses, handy for examples and tests.
 *
 * These are convenience constants only — the SDK itself never depends on them.
 */

import { NATIVE, ZERO } from "./token.js";

// Base (chain 8453)
export const Base = {
  WETH: "0x4200000000000000000000000000000000000006",
  USDC: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
  USDbC: "0xd9aAEc86B65D86f6A7B5B1b0c42FFA531710b6CA",
  DAI: "0x50c5725949A6F0c72E6C4a641F24049A917DB0Cb",
  cbBTC: "0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf",
} as const;

// BSC (chain 56)
export const Bsc = {
  WBNB: "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c",
  USDT: "0x55d398326f99059fF775485246999027B3197955",
  USDC: "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d",
  CAKE: "0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82",
} as const;

export const NATIVE_TOKEN = NATIVE;
export const ZERO_ADDRESS = ZERO;

/**
 * Known private-mempool / MEV-protection relay RPCs.
 *
 * Pass one as `new SallyClient(..., { privateRpcUrl: PrivateRelays.X })`.
 * Flashbots Protect is Ethereum-L1 only; BSC has 48.club / bloXroute; Base's
 * sequencer is centralized (limited public-mempool MEV), so a private relay
 * matters most on L1 — verify your chain actually has one before relying on it.
 */
export const PrivateRelays = {
  FLASHBOTS_FAST: "https://rpc.flashbots.net/fast", // ETH mainnet
  FLASHBOTS: "https://rpc.flashbots.net", // ETH mainnet
  MEVBLOCKER: "https://rpc.mevblocker.io", // ETH mainnet
  BSC_48CLUB: "https://rpc.48.club", // BSC
  BSC_BLOXROUTE: "https://bsc.rpc.blxrbdn.com", // BSC
} as const;
