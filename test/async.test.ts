/**
 * Async client fork smoke tests. Port of the Python `test_async.py`.
 *
 * Run:  SALLY_RPC_URL=http://127.0.0.1:8547 npx vitest run test/async.test.ts
 * Auto-skips when no Base fork is reachable.
 */

import { describe, it, expect, beforeAll } from "vitest";
import { Contract, getAddress } from "ethers";
import { AsyncSallyClient } from "../dist/aio/index.js";
import { Base } from "../dist/index.js";

const FORK = process.env.SALLY_RPC_URL ?? "http://127.0.0.1:8547";
const ANVIL_KEY = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
const ONE = 10n ** 18n;

const WETH_DEPOSIT_ABI = [
  { name: "deposit", type: "function", stateMutability: "payable", inputs: [], outputs: [] },
];

let connected = false;
beforeAll(async () => {
  connected = await new AsyncSallyClient("base", FORK).isConnected();
});
function need(ctx: { skip: () => void }) {
  if (!connected) ctx.skip();
}

describe("async fork", () => {
  it("connect and concurrent reads", async (ctx) => {
    need(ctx);
    const c = new AsyncSallyClient("base", FORK);
    const [usd, q, paused] = await Promise.all([
      c.prices.usd(Base.USDC),
      c.swap.quote(Base.WETH, Base.USDC, ONE),
      c.liquidity.isPaused(),
    ]);
    expect(usd.asFloat).toBeCloseTo(1.0, 1);
    expect(q.estimatedAmountOut).toBeGreaterThan(0n);
    expect([true, false]).toContain(paused);
  });

  it("token_info probe", async (ctx) => {
    need(ctx);
    const c = new AsyncSallyClient("base", FORK);
    const ti = await c.swap.tokenInfo(Base.USDC);
    expect(ti.buySuccess && !ti.isHoneypot).toBe(true);
  });

  it("plan and swap", async (ctx) => {
    need(ctx);
    const c = new AsyncSallyClient("base", FORK, { privateKey: ANVIL_KEY });
    const weth = c.token(Base.WETH);
    const dep = new Contract(getAddress(Base.WETH), WETH_DEPOSIT_ABI, c.w3);
    await c.send(dep.getFunction("deposit"), [], { value: ONE, simulate: false });
    await weth.ensureAllowance(c.addresses["swap"], ONE);

    const plan = await c.swap.plan(Base.WETH, Base.USDC, ONE);
    expect(plan.isSafe).toBe(true);
    expect(plan.candidates.length).toBeGreaterThanOrEqual(2);
    expect(plan.simulatedOut && plan.simulatedOut > 0n).toBeTruthy();

    const usdc = c.token(Base.USDC);
    const before = await usdc.balanceOf(c.address!);
    const receipt = await c.swap.execute(Base.WETH, Base.USDC, ONE, { slippageBps: 100 });
    expect(Number(receipt.status)).toBe(1);
    expect(await usdc.balanceOf(c.address!)).toBeGreaterThan(before);
  });
});
