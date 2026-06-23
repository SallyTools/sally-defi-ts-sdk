/**
 * Shared config for the examples.
 *
 * Reads RPC + key from the environment so examples never hard-code secrets:
 *
 *     export SALLY_RPC_URL=http://127.0.0.1:8547    # a Base RPC or anvil fork
 *     export SALLY_PRIVATE_KEY=0x…                  # only needed for write examples
 *
 * On an anvil fork, anvil account #0 is funded — its well-known key is the default
 * below (safe: it is public and only valid on local test nodes).
 */

export const RPC = process.env.SALLY_RPC_URL ?? "http://127.0.0.1:8547";
// anvil's public test account #0 — local forks only, never a real key.
export const KEY =
  process.env.SALLY_PRIVATE_KEY ??
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
