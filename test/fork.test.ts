/**
 * Base fork smoke tests — exercise live reads and a real swap against an anvil
 * fork. Port of the Python `test_fork.py`.
 *
 * Run:  SALLY_RPC_URL=http://127.0.0.1:8547 npx vitest run test/fork.test.ts
 *       (needs:  anvil --fork-url $BASE_RPC --port 8547 --chain-id 8453)
 *
 * Auto-skips every test when no fork is reachable (mirrors the Python conftest).
 */

import { describe, it, expect, beforeAll } from "vitest";
import { Contract, getAddress, toUtf8String } from "ethers";
import {
  SallyClient,
  SallyConfigError,
  SallyError,
  SallyRouteError,
  Base,
  NATIVE,
  SwapPath,
  SwapStep,
} from "../dist/index.js";

const FORK = process.env.SALLY_RPC_URL ?? "http://127.0.0.1:8547";
const ANVIL_KEY = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
const ONE_WETH = 10n ** 18n;

const WETH_DEPOSIT_ABI = [
  { name: "deposit", type: "function", stateMutability: "payable", inputs: [], outputs: [] },
];

let connected = false;
beforeAll(async () => {
  connected = await new SallyClient("base", FORK).isConnected();
});
function need(ctx: { skip: () => void }) {
  if (!connected) ctx.skip();
}

function client() {
  return new SallyClient("base", FORK);
}
function signer() {
  return new SallyClient("base", FORK, { privateKey: ANVIL_KEY });
}
async function wrapWeth(c: SallyClient, amount: bigint) {
  const weth = new Contract(getAddress(Base.WETH), WETH_DEPOSIT_ABI, c.w3);
  await c.send(weth.getFunction("deposit"), [], { value: amount, simulate: false });
}

describe("fork: reads", () => {
  it("version and chain id", async (ctx) => {
    need(ctx);
    const c = client();
    expect(c.chainId).toBe(8453);
    const v = await c.swapContract.getFunction("version").staticCall();
    expect(toUtf8String(v).replace(/\0+$/, "")).toBe("v2.0.2");
  });

  it("prices", async (ctx) => {
    need(ctx);
    const c = client();
    expect((await c.prices.usd(Base.USDC)).asFloat).toBeCloseTo(1.0, 1);
    expect((await c.prices.usdImpact(Base.WETH)).asFloat).toBeGreaterThan(100);
    expect(await c.prices.spot(Base.WETH, Base.USDC)).toBeGreaterThan(0n);
    expect(await c.prices.usdLiquidity(Base.WETH)).toBeGreaterThan(0n);
  });

  it("swap quote round-trips", async (ctx) => {
    need(ctx);
    const q = await client().swap.quote(Base.WETH, Base.USDC, ONE_WETH);
    expect(q.stepCount).toBeGreaterThanOrEqual(1);
    expect(q.estimatedAmountOut).toBeGreaterThan(0n);
    expect(q.toTuple()[3]).toBe(q.stepCount);
  });

  it("wallet balances", async (ctx) => {
    need(ctx);
    const c = client();
    const out = await c.wallet.balances(c.addresses["treasury"], [Base.WETH, Base.USDC]);
    expect(out.length).toBe(2);
    expect(out.every((b) => b.decimals === 6 || b.decimals === 18)).toBe(true);
  });

  it("liquidity reads", async (ctx) => {
    need(ctx);
    const c = client();
    expect(await c.liquidity.dexCount(2)).toBeGreaterThan(0);
    const names = (await c.liquidity.dexes(2)).map((d) => d[0] as string);
    expect(names.some((n) => n.includes("Uniswap") || n.includes("Aerodrome"))).toBe(true);
    expect(await c.liquidity.usdValue(Base.WETH, ONE_WETH)).toBeGreaterThan(0n);
  });

  it("swap config getters stay on Swap module", async (ctx) => {
    need(ctx);
    const c = client();
    expect(await c.swap.perHopSlippageBps()).toBeGreaterThanOrEqual(0);
    expect((await c.swap.usdStables()).length).toBeGreaterThanOrEqual(1);
    expect((await c.swap.poolManagerV4()).startsWith("0x")).toBe(true);
  });

  it("fees", async (ctx) => {
    need(ctx);
    const c = client();
    expect(await c.fees.feeBasisPoints()).toBeGreaterThanOrEqual(0n);
    const [fee, net] = await c.fees.swapFee(ONE_WETH);
    expect(fee + net).toBe(ONE_WETH);
  });

  it("mnemonic signer derives anvil account 0", async (ctx) => {
    need(ctx);
    const mn = "test test test test test test test test test test test junk";
    const c = new SallyClient("base", FORK, { mnemonic: mn });
    expect(c.canSign).toBe(true);
    expect(c.address).toBe("0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266");
  });

  it("external signing build-only", async (ctx) => {
    need(ctx);
    const me = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
    const ext = new SallyClient("base", FORK, { address: me });
    expect(ext.canSign).toBe(false);
    const build = await ext.swap.execute(Base.WETH, Base.USDC, ONE_WETH, { buildOnly: true });
    expect(build.plan.isSafe).toBe(true);
    expect(build.swapTx.to).toBe(ext.addresses["swap"]);
    expect("data" in build.swapTx && "nonce" in build.swapTx).toBe(true);
    expect(build.plan.expectedOut).toBeGreaterThan(0n);
    expect(build.plan.minOut).toBeGreaterThan(0n);
  });

  it("preview decodes call", async (ctx) => {
    need(ctx);
    const c = client();
    const fn = c.swapContract.getFunction("getBestSwapPath");
    const [name, args] = c.decodeCall(fn, [Base.WETH, Base.USDC, ONE_WETH]);
    expect(name).toBe("getBestSwapPath");
    expect(new Set(Object.keys(args))).toEqual(new Set(["tokenIn", "tokenOut", "amountIn"]));
  });

  it("token_info probe works", async (ctx) => {
    need(ctx);
    const ti = await client().swap.tokenInfo(Base.USDC);
    expect(ti.buySuccess && ti.sellSuccess).toBe(true);
    expect(ti.isHoneypot).toBe(false);
  });

  it("supports permit detection", async (ctx) => {
    need(ctx);
    const c = client();
    expect(await c.token(Base.USDC).supportsPermit()).toBe(true);
    expect(await c.token(Base.WETH).supportsPermit()).toBe(false);
  });

  it("read-only write guarded", async (ctx) => {
    need(ctx);
    await expect(client().swap.execute(Base.WETH, Base.USDC, ONE_WETH)).rejects.toThrow(SallyConfigError);
  });

  it("private default off without relay", async (ctx) => {
    need(ctx);
    expect(signer().privateRpcUrl).toBeNull();
  });
});

describe("fork: writes", () => {
  it("swap execute erc20", async (ctx) => {
    need(ctx);
    const c = signer();
    const me = c.address!;
    const usdc = c.token(Base.USDC);
    await wrapWeth(c, ONE_WETH);
    const before = await usdc.balanceOf(me);
    const receipt = await c.swap.execute(Base.WETH, Base.USDC, ONE_WETH, { slippageBps: 100 });
    expect(Number(receipt.status)).toBe(1);
    expect(await usdc.balanceOf(me)).toBeGreaterThan(before);
  });

  it("swap native in", async (ctx) => {
    need(ctx);
    const c = signer();
    const me = c.address!;
    const usdc = c.token(Base.USDC);
    const before = await usdc.balanceOf(me);
    const path = await c.swap.quote(Base.WETH, Base.USDC, 10n ** 17n);
    const receipt = await c.swap.execute(NATIVE, Base.USDC, 10n ** 17n, { slippageBps: 300, path });
    expect(Number(receipt.status)).toBe(1);
    expect(await usdc.balanceOf(me)).toBeGreaterThan(before);
  });

  it("plan compares and simulates", async (ctx) => {
    need(ctx);
    const c = signer();
    await wrapWeth(c, ONE_WETH);
    await c.token(Base.WETH).ensureAllowance(c.addresses["swap"], ONE_WETH);
    const plan = await c.swap.plan(Base.WETH, Base.USDC, ONE_WETH);
    expect(plan.isSafe).toBe(true);
    expect(plan.candidates.length).toBeGreaterThanOrEqual(2);
    expect(plan.simulatedOut && plan.simulatedOut > 0n).toBeTruthy();
    expect(plan.minOut).toBeLessThan(plan.simulatedOut!);
    const wnative = await c.swap.wnative();
    expect(plan.route.checkIntegrity(Base.WETH, Base.USDC, wnative)).toEqual([]);
    const best = plan.candidates.filter((c2) => c2.usable).reduce((a, b) => (b.score > a.score ? b : a));
    expect(plan.expectedOut).toBe(best.score);
  });

  it("integrity guard blocks tampered path", async (ctx) => {
    need(ctx);
    const c = signer();
    const q = await c.swap.quote(Base.WETH, Base.USDC, ONE_WETH);
    const fs = q.firstStep;
    const tampered = new SwapPath(
      new SwapStep(fs.version, [Base.USDC, Base.USDC], fs.dexPath, fs.pools, fs.baseToken, fs.estimatedAmountOut),
      q.secondStep,
      q.thirdStep,
      q.stepCount,
    );
    await expect(
      c.swap.execute(Base.WETH, Base.USDC, ONE_WETH, { path: tampered }),
    ).rejects.toThrow(SallyRouteError);
  });

  it("revert is typed", async (ctx) => {
    need(ctx);
    const c = signer();
    await wrapWeth(c, ONE_WETH);
    await expect(
      c.swap.execute(Base.WETH, Base.USDC, ONE_WETH, { minOutput: 10n ** 30n }),
    ).rejects.toThrow(SallyError);
  });

  it("swap with permit approval falls back", async (ctx) => {
    need(ctx);
    const c = signer();
    const me = c.address!;
    const usdc = c.token(Base.USDC);
    if ((await usdc.balanceOf(me)) < 10n ** 8n) {
      await wrapWeth(c, ONE_WETH);
      await c.swap.execute(Base.WETH, Base.USDC, ONE_WETH, { slippageBps: 200 });
    }
    const receipt = await c.swap.execute(Base.USDC, Base.WETH, 10n ** 8n, {
      slippageBps: 300,
      approval: "permit",
    });
    expect(Number(receipt.status)).toBe(1);
  });

  it("private broadcast path", async (ctx) => {
    need(ctx);
    const me = new SallyClient("base", FORK, { privateKey: ANVIL_KEY }).address!;
    const cp = new SallyClient("base", FORK, { privateKey: ANVIL_KEY, privateRpcUrl: FORK });
    await wrapWeth(cp, 10n ** 15n);
    const usdc = cp.token(Base.USDC);
    const before = await usdc.balanceOf(me);
    const receipt = await cp.swap.execute(Base.WETH, Base.USDC, 5n * 10n ** 14n, {
      slippageBps: 300,
      tx: { private: true },
    });
    expect(Number(receipt.status)).toBe(1);
    expect(await usdc.balanceOf(me)).toBeGreaterThan(before);
  });
});
