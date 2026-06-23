# Examples

Runnable, fork-validated scripts. Reads work against any Base RPC or a local
anvil fork; writes need a funded signer. Config comes from `_shared.ts` (env vars).

The examples import from the built `../dist` output (run `npm run build` first),
so type-resolution uses the shipped `.d.ts`. Run them with a TypeScript runner
such as [`tsx`](https://github.com/privatenumber/tsx):

```bash
# build the SDK once (produces ../dist)
npm run build

# start a Base fork (writes never touch mainnet)
anvil --fork-url $BASE_RPC --port 8547 --chain-id 8453 &
export SALLY_RPC_URL=http://127.0.0.1:8547
# anvil account #0 is funded on a fork (public test key — local only):
export SALLY_PRIVATE_KEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80

npx tsx examples/01_prices.ts
npx tsx examples/03_swap.ts
```

| File | Shows | Needs signer |
|---|---|---|
| `01_prices.ts` | display vs execution price, spot, USD liquidity | no |
| `02_token_safety.ts` | honeypot / buy-sell-tax screen | no |
| `03_swap.ts` | the safe flow: `plan` (vet) then `execute` | yes |
| `04_swap_advanced.ts` | native-in, route inspection, custom `SafetyConfig`, referral | yes |
| `05_add_liquidity.ts` | add V2 + V3 (locked) liquidity, list locks | yes |
| `06_manage_liquidity.ts` | positions, claimable fees, locks, pool state | no |
| `07_wallet_and_referrals.ts` | balances with live USD, referral fees | no |
| `08_external_signing.ts` | mnemonic, keyless build mode, preview/decode | no |
| `09_async.ts` | `AsyncSallyClient` — concurrent reads + swap | yes |
| `10_ai_agent_tools.ts` | typed returns wrapped as LLM tool functions | no |

`_shared.ts` holds the RPC/key config so no example hard-codes secrets.

Note: every SDK method is async in TypeScript, so the examples `await` each call.
Example `09` uses `AsyncSallyClient` and `Promise.all` for concurrent route quoting
and simulation.
