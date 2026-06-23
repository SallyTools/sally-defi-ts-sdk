/**
 * BSC fork smoke tests. Port of the Python `test_fork_bsc.py`.
 *
 * Run:  SALLY_BSC_RPC_URL=http://127.0.0.1:8548 npx vitest run test/fork_bsc.test.ts
 *       (needs:  anvil --fork-url $BSC_RPC --port 8548 --chain-id 56)
 *
 * Auto-skips when no BSC fork is reachable.
 */

import { describe, it, expect, beforeAll } from "vitest";
import { Contract, getAddress, toUtf8String } from "ethers";
import { SallyClient, Bsc } from "../dist/index.js";

const FORK = process.env.SALLY_BSC_RPC_URL ?? "http://127.0.0.1:8548";
const ANVIL_KEY = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
const ONE = 10n ** 18n;

const WBNB_DEPOSIT_ABI = [
  { name: "deposit", type: "function", stateMutability: "payable", inputs: [], outputs: [] },
];

let connected = false;
beforeAll(async () => {
  connected = await new SallyClient("bsc", FORK).isConnected();
});
function need(ctx: { skip: () => void }) {
  if (!connected) ctx.skip();
}

function bscClient() {
  return new SallyClient("bsc", FORK);
}
function bscSigner() {
  return new SallyClient("bsc", FORK, { privateKey: ANVIL_KEY });
}
async function wrapWbnb(c: SallyClient, amount: bigint) {
  const dep = new Contract(getAddress(Bsc.WBNB), WBNB_DEPOSIT_ABI, c.w3);
  await c.send(dep.getFunction("deposit"), [], { value: amount, simulate: false });
}

describe("bsc fork", () => {
  it("identity", async (ctx) => {
    need(ctx);
    const c = bscClient();
    expect(c.chainId).toBe(56);
    const v = await c.swapContract.getFunction("version").staticCall();
    expect(toUtf8String(v).replace(/\0+$/, "")).toBe("v2.0.2");
  });

  it("prices", async (ctx) => {
    need(ctx);
    const c = bscClient();
    expect((await c.prices.usd(Bsc.USDT)).asFloat).toBeCloseTo(1.0, 1);
    expect((await c.prices.usd(Bsc.WBNB)).asFloat).toBeGreaterThan(50);
  });

  it("quote", async (ctx) => {
    need(ctx);
    const q = await bscClient().swap.quote(Bsc.WBNB, Bsc.USDT, ONE);
    expect(q.stepCount).toBeGreaterThanOrEqual(1);
    expect(q.estimatedAmountOut).toBeGreaterThan(0n);
  });

  it("has no v4", async (ctx) => {
    need(ctx);
    const c = bscClient();
    expect(await c.liquidity.dexCount(4)).toBe(0);
    const names = (await c.liquidity.dexes(2)).map((d) => d[0] as string);
    expect(names.some((n) => n.includes("Pancake"))).toBe(true);
  });

  it("token_info probe", async (ctx) => {
    need(ctx);
    const ti = await bscClient().swap.tokenInfo(Bsc.USDT);
    expect(ti.buySuccess && !ti.isHoneypot).toBe(true);
  });

  it("swap wbnb to usdt", async (ctx) => {
    need(ctx);
    const c = bscSigner();
    const me = c.address!;
    const usdt = c.token(Bsc.USDT);
    await wrapWbnb(c, 10n ** 17n);
    const before = await usdt.balanceOf(me);
    const receipt = await c.swap.execute(Bsc.WBNB, Bsc.USDT, 10n ** 17n, { slippageBps: 300 });
    expect(Number(receipt.status)).toBe(1);
    expect(await usdt.balanceOf(me)).toBeGreaterThan(before);
  });
});
