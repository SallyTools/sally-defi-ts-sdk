# Why sally-defi-ts-sdk — comparison & trade-offs

[← docs index](README.md) · [sally.tools](https://sally.tools) · `support@sally.tools`

> Honest comparison against the JS/TS DeFi/EVM SDK landscape. Sally is a
> high-level client for **one protocol** on **two chains** — the table marks each
> capability as shipped out of the box, not what you could build on top.

### (A) Feature comparison

| Capability | raw ethers.js / viem | Uniswap SDK | eth_defi (Python) | web3.js | 1inch / 0x / ParaSwap SDKs | **sally-defi-ts-sdk** |
|---|---|---|---|---|---|---|
| Typed object returns | No (`Result` arrays / tuples) | Partial (`Trade`, `Pool`, `Position`) | Partial (`TradeSuccess`, `PairDetails`, etc.) | No (plain objects / arrays) | Partial (JSON dicts; some typed clients) | **Yes** (`SwapPath`, `V3Position`, `SwapPlan`, …) |
| Multi-route best-execution | No | Partial (`AlphaRouter`, single-protocol) | Partial (per-DEX helpers, not cross-route auto-select) | No | **Yes** (off-chain aggregation, their core product) | **Yes** (enumerates + simulates routes, picks best realized out) |
| On-chain simulation before send | No | No | Partial (Anvil fork tooling for tests, not auto in swap path) | No | No (off-chain quote only) | **Yes** (simulates every candidate route on-chain pre-send) |
| Honeypot / tax screening | No | No | Partial (TokenSniffer / Hexens API integrations, opt-in) | No | No | **Yes** (built-in probe on output token in swap path) |
| Slippage / min-out guard | No (manual) | Partial (`slippageTolerance` param) | Yes (`swap_with_slippage_protection`) | No (manual) | Yes (API returns min-out / slippage param) | **Yes** (`minOut` derived from simulation) |
| Balance-delta assertion | No | No | No | No | No | **Yes** (asserts received ≥ minOut after send) |
| Async / non-blocking | Yes (promises) | Yes (promises) | No (sync; multicall for speed) | Yes (promises) | Partial (depends on client) | **Yes** (every call async; `AsyncSallyClient` adds concurrent quoting) |
| Permit / Permit2 | Manual | Partial (`permit` helpers in some packages) | No (not documented) | Manual | Partial (0x uses Permit2) | **Yes** (EIP-2612 permit; Permit2 documented) |
| Private mempool / MEV protection | Manual (custom provider) | No | Partial (MEVBlocker tutorial) | Manual | Partial (some support flashbots/protect endpoints) | **Yes** (`privateRpcUrl`, Flashbots relay) |
| Multichain | Yes (any RPC) | **Yes** (mainnet + many L2s) | **Yes** (Base, BSC, Arbitrum, Polygon, …) | Yes (any RPC) | **Yes** (17+ chains for 0x) | Partial (**Base + BSC only**) |
| Beginner ergonomics | No (low-level) | Partial (need to assemble approve/route/send) | No (building-block library) | No (low-level) | Partial (one API call, but you wire signing/sending) | **Yes** (one `SallyClient`, safe defaults) |
| AI-agent friendliness | No | No | No | No | Partial (REST = easy to call) | **Yes** (JSON-able typed returns, documented tool surface) |
| Fully on-chain (no API / subgraph / backend) | **Yes** (raw RPC) | Partial (routing API / subgraph for some flows) | Partial (some helpers use subgraphs / price APIs) | **Yes** (raw RPC) | **No** (requires the aggregator's off-chain API) | **Yes** (every read is an `eth_call`; data path is chain-only) |
| Install size / deps | Light (`ethers` or `viem`) | Medium (several `@uniswap/*` packages) | **Heavy** (pandas/gql/web3 stack; many optional extras) | Light | Very light (HTTP client) | Light (one runtime dep: `ethers`) |

Honesty flags worth keeping when you publish:
- **eth_defi (Python) is the strongest feature peer.** It genuinely has MEVBlocker, TokenSniffer/Hexens screening, Anvil simulation, slippage-protected swaps and broad multichain support. Sally's edge over it is *integration and ergonomics* (these are stitched into one safe `execute` path with balance-delta assertion and typed plans), **not** that Sally invented these capabilities. Do not claim simulation/screening/MEV as Sally-unique.
- **Aggregators (1inch/0x/ParaSwap) already do multi-route best-execution better** across far more chains and liquidity sources — that is their whole product. Sally's routing is scoped to its own protocol's pools. 0x already uses Permit2. Frame Sally's routing advantage as "safe execution wrapper," not "best prices on earth."
- **The Uniswap SDK** is the closest typed JS peer for routing, but it targets Uniswap's own pools, leaves approve/sign/send choreography to you, and has no honeypot/tax screening or post-trade balance-delta check — a fair "what you assemble yourself" baseline.
- **Balance-delta assertion** is the one row where Sally appears genuinely differentiated across the set — keep it, it's defensible.

### (B) Genuine advantages

- **Exact realized output, not an estimate.** Routing and `minOut` are decided on the `amountOut` returned by an `eth_call` of the *real* `executeHybridSwap` — the value the contract measures from on-chain `balanceOf` deltas and transfers to the caller — not on a reserve-formula quote like `getBestSwapPath` or an aggregator's off-chain estimate. `plan.simulatedOut` is what you would actually receive against current state; `quote.estimatedAmountOut` is the estimate it replaces.
- **One safe code path, not five primitives.** A single `swap.execute` does approve → route enumeration → on-chain simulation → output-token honeypot/tax probe → simulation-derived `minOut` → send → post-trade balance-delta assertion. With raw ethers.js/viem or aggregator SDKs you assemble and own each of those steps yourself.
- **Simulate-before-execute is in the hot path, not the test suite.** eth_defi gives you Anvil for *tests*; aggregators give an off-chain quote. Sally simulates each candidate route against live chain state at execute time and selects on *realized* output.
- **Post-trade verification.** The balance-delta assertion (received ≥ minOut after the receipt) is a safety check none of the compared tools ship by default — it catches fee-on-transfer / honeypot behavior that a pre-trade quote can miss.
- **Typed objects end-to-end.** `pos.liquidity` instead of `result[7]`, `SwapPlan.isSafe`, `quote.estimatedAmountOut` — discoverable, autocomplete-friendly, and serialization-ready. The package ships `.d.ts` type declarations, so everything is typed at the call site.
- **AI-agent-ready by construction.** Every return is a JSON-able, documented typed object, so exposing the protocol as LLM tools is mechanical — no schema hand-writing, no tuple decoding (just stringify the `bigint` fields).
- **Fully on-chain / decentralized.** Routing, pricing, positions, balances and honeypot screening are all read with direct `eth_call`s — no Sally API, no Graph Node / subgraph, no indexer, no backend in the data path. Point it at any RPC or your own node and you trust nothing but the chain. Aggregator SDKs (1inch/0x/ParaSwap) *require* their off-chain API; subgraph-backed tools require a running indexer.
- **Modern, narrow dependency surface.** ethers v6, Node ≥18, a single runtime dependency (`ethers`). Far lighter to install and audit than the pandas/gql/notebook stack eth_defi pulls in or the multi-package `@uniswap/*` set.
- **Single source of truth for addresses/ABIs.** Everything comes from the bundled `deployment.json`; nothing hard-coded, so a new deployment is a drop-in — no scattered constants to update.
- **Safety knobs are first-class.** `new SafetyConfig({ slippageBps, taxBlockBps, priceImpactBlockBps })` lets you set guard rails declaratively instead of re-implementing checks per call.
- **MEV protection is a constructor argument.** `privateRpcUrl: PrivateRelays.FLASHBOTS_FAST` routes through a private relay without you wiring a custom provider.
- **Concurrent async client** (`AsyncSallyClient`) with the same safe semantics — fans out candidate quoting/simulation with `Promise.all`.

### (C) Honest limitations / trade-offs

- **Single protocol.** Sally routes only within the Sally CrossHybrid protocol's own pools. It is **not** a general DEX aggregator — for absolute best price across all of DeFi, 1inch / 0x / ParaSwap will typically beat it because they aggregate 100+ liquidity sources.
- **Two chains only.** Base + BSC. eth_defi, the Uniswap SDK and the major aggregators support many more networks (Arbitrum, Polygon, Avalanche, Ethereum mainnet, etc.).
- **Hard dependency on Sally's deployed contracts.** Functionality, security and uptime are tied to the Sally v2.0.2 contracts and their proxies; if they're paused, upgraded, or deprecated, the SDK follows. Generic libraries have no such single-counterparty dependency.
- **Not a generic contract toolkit.** Unlike raw ethers.js/viem, Sally won't help you with arbitrary contracts, custom protocols, compilation, or testing infrastructure — it's a focused client, not a framework.
- **Younger and narrower than the alternatives.** Small surface area; ethers.js and the Uniswap SDK have years of production hardening, large test corpora and community scrutiny.
- **The "safety" features are protocol-scoped.** Honeypot screening and simulation apply to swaps routed through Sally; they are not a general-purpose token-risk service you can point at arbitrary trades elsewhere.

### (D) "Better for X" framings

- **For beginners:** One object, safe defaults. `new SallyClient("base", RPC)` to read, add a key to trade — no ABI wrangling, no manual `minOut` math, no separate approve/quote/sign/send choreography. The Uniswap SDK is the closest typed peer but leaves the approve/sign/send orchestration and risk screening to you.
- **For AI agents:** Typed, JSON-serializable, documented returns make every method a ready-made tool schema. You hand an LLM `swap.plan(...).isSafe` and a structured `candidates` list instead of asking it to decode tuples or babysit a multi-step transaction pipeline.
- **For safety-conscious traders:** The only client in this set that *simulates each route on-chain at execute time, screens the output token, derives min-out from the simulation, and then asserts the balance actually grew*. Defense in depth in the live path, not just in tests.
- **For liquidity managers:** First-class V2/V3/V4/Slipstream add/increase/decrease/remove, locks, fee claiming and harvest as typed calls (`positionsV3`, `claimableFees`, `Lock`) — aggregator APIs don't touch LP management, and the Uniswap SDK / eth_defi make you build that orchestration yourself.

---

Sources:
- [ethers.js docs](https://docs.ethers.org/v6/) · [viem docs](https://viem.sh/) · [web3.js docs](https://web3js.readthedocs.io/)
- [Uniswap SDK docs](https://docs.uniswap.org/sdk/v3/overview) · [@uniswap/smart-order-router (AlphaRouter)](https://github.com/Uniswap/smart-order-router)
- [tradingstrategy-ai/web3-ethereum-defi GitHub](https://github.com/tradingstrategy-ai/web3-ethereum-defi) · [eth_defi docs](https://web3-ethereum-defi.readthedocs.io/index.html)
- [1inch Swap API docs](https://docs.1inch.io/docs/aggregation-protocol/api/swap-params/) · [0x Swap API](https://0x.org/products/swap) · [0x on BSC](https://0x.org/post/start-building-with-0x-api-on-binance-smart-chain) · [ParaSwap SDK](https://github.com/paraswap/paraswap-sdk)
- Sally SDK local repo: `/home/seven/Desktop/Sally-DeFi-ts-sdk/README.md`, `/home/seven/Desktop/Sally-DeFi-ts-sdk/package.json`
