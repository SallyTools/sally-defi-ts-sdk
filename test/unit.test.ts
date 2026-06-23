/**
 * Offline unit / smoke tests — no network. Port of the Python `test_unit.py`.
 * Covers loading, typing, route integrity, revert decoding and signing.
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  AbiCoder,
  Wallet,
  getAddress,
  verifyTypedData,
} from "ethers";

import {
  SallyClient,
  SallyConfigError,
  SallyRevert,
  SafetyConfig,
  TokenAmount,
  SwapPath,
  TokenInfo,
  Swap,
  Base,
  PrivateRelays,
  PERMIT2_ADDRESS,
  signPermit2612,
  signPermitSingle,
  decodeRevert,
  ZERO,
  deployment,
} from "../dist/index.js";

const coder = AbiCoder.defaultAbiCoder();

describe("deployment", () => {
  it("release and chains", () => {
    expect(deployment.release()).toBe("v2.0.2");
    expect(new Set(deployment.supportedChains())).toEqual(new Set(["base", "bsc"]));
  });

  it.each([
    ["base", "base"],
    [8453, "base"],
    ["bsc", "bsc"],
    [56, "bsc"],
    ["bnb", "bsc"],
  ])("chain alias %s -> %s", (alias, key) => {
    expect(deployment.normalizeChain(alias as any)).toBe(key);
  });

  it("unknown chain raises", () => {
    expect(() => deployment.normalizeChain("solana")).toThrow();
  });

  it("proxy fallback addresses", () => {
    const a = deployment.addresses("base");
    expect(a["lens"]).toBe(a["swap"]);
    expect(a["sidecar"]).toBe(a["liquidity"]);
    expect(a["lens"]).not.toBe(a["lens_direct"]);
  });

  it("abi components present", () => {
    for (const comp of ["swap", "liquidity", "lens", "sidecar", "treasury"]) {
      const abi = deployment.abi("base", comp);
      expect(abi.some((x: any) => x.type === "function")).toBe(true);
    }
  });

  it("bsc has no v4", () => {
    expect("utilsV4" in deployment.chain("bsc")).toBe(false);
    expect("utils_v4" in deployment.addresses("bsc")).toBe(false);
  });
});

describe("SwapPath", () => {
  const step = (tokens: string[], est = 1000n) => [2, tokens, [1], ["0x" + "22".repeat(20)], "0x" + "00".repeat(20), est];
  const empty = () => [0, [], [], [], "0x" + "00".repeat(20), 0n];

  it("roundtrip", () => {
    const raw = [
      [2, ["0x" + "11".repeat(20)], [1], ["0x" + "22".repeat(20)], "0x" + "00".repeat(20), 1000n],
      empty(),
      empty(),
      1,
    ];
    const p = SwapPath.fromRaw(raw);
    expect(p.stepCount).toBe(1);
    expect(p.estimatedAmountOut).toBe(1000n);
    const t = p.toTuple();
    expect(t[3]).toBe(1);
    expect(t[0][0]).toBe(2);
  });

  it("integrity sound", () => {
    const ti = "0x" + "aa".repeat(20);
    const mid = "0x" + "bb".repeat(20);
    const to = "0x" + "cc".repeat(20);
    const p = SwapPath.fromRaw([step([ti, mid]), step([mid, to]), empty(), 2]);
    expect(p.checkIntegrity(ti, to)).toEqual([]);
  });

  it("wrong output detected", () => {
    const ti = "0x" + "aa".repeat(20);
    const to = "0x" + "cc".repeat(20);
    const wrong = "0x" + "dd".repeat(20);
    const p = SwapPath.fromRaw([step([ti, wrong]), empty(), empty(), 1]);
    const problems = p.checkIntegrity(ti, to);
    expect(problems.length).toBeGreaterThan(0);
    expect(problems[0]).toContain("end");
  });

  it("broken hop detected", () => {
    const ti = "0x" + "aa".repeat(20);
    const to = "0x" + "cc".repeat(20);
    const p = SwapPath.fromRaw([step([ti, "0x" + "11".repeat(20)]), step([to, to]), empty(), 2]);
    expect(p.checkIntegrity(ti, to).some((x) => x.includes("broken"))).toBe(true);
  });

  it("native maps to wnative", () => {
    const wnative = "0x4200000000000000000000000000000000000006";
    const to = "0x" + "cc".repeat(20);
    const native = "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE";
    const p = SwapPath.fromRaw([step([wnative, to]), empty(), empty(), 1]);
    expect(p.checkIntegrity(native, to, wnative)).toEqual([]);
  });
});

describe("safety / types", () => {
  it("safety config defaults", () => {
    const cfg = new SafetyConfig();
    expect(cfg.slippageBps).toBe(50);
    expect(cfg.deadlineSecs).toBe(1200);
    expect(cfg.priceImpactBlockBps).toBe(1500);
    expect(cfg.unlimitedApproval).toBe(false);
  });

  it("tokeninfo honeypot math", () => {
    const ti = TokenInfo.fromRaw([100n, 100n, 100n, 0n, true, true, false]);
    expect(ti.isHoneypot).toBe(true);
    expect(ti.sellTaxBps).toBe(10_000);
  });

  it("tax bps uses Python banker's rounding (half-to-even)", () => {
    // (1 - 3/32) * 10000 = 9062.5 exactly -> Python round() -> 9062 (even).
    // JS Math.round would give 9063; banker's rounding matches Python.
    const ti = TokenInfo.fromRaw([32n, 3n, 0n, 0n, true, true, true]);
    expect(ti.buyTaxBps).toBe(9062);
  });

  it("token amount decimals", () => {
    expect(TokenAmount.fromHuman("1.5", 6).raw).toBe(1_500_000n);
    expect(new TokenAmount(1_500_000n, 6).human).toBeCloseTo(1.5);
  });
});

describe("revert decoding", () => {
  it("known custom error", () => {
    // InsufficientOutput() selector observed on-chain.
    const rev = decodeRevert("base", "0xbb2875c3");
    expect(rev).toBeInstanceOf(SallyRevert);
    expect(rev.name).toBe("InsufficientOutput");
  });

  it("error string", () => {
    const data = "0x08c379a0" + coder.encode(["string"], ["boom"]).slice(2);
    const rev = decodeRevert("base", data);
    expect(rev.name).toBe("Error");
    expect(rev.message).toBe("boom");
    expect(rev.toString()).toBe("Error: boom");
  });

  it("panic", () => {
    const data = "0x4e487b71" + coder.encode(["uint256"], [0x11]).slice(2);
    const rev = decodeRevert("base", data);
    expect(rev.name).toBe("Panic");
    expect(rev.message).toContain("overflow");
  });
});

describe("signing", () => {
  it("eip2612 recovers to signer", async () => {
    const acct = new Wallet("0x" + "11".repeat(32));
    const token = "0x" + "ab".repeat(20);
    const spender = "0x" + "cd".repeat(20);
    const [v, r, s] = await signPermit2612(acct, {
      token, tokenName: "Test", version: "1", chainId: 8453,
      owner: acct.address, spender, value: 10n ** 18n, nonce: 0, deadline: 99999999999,
    });
    expect([27, 28]).toContain(v);
    expect(r.length).toBe(66); // 0x + 32 bytes
    expect(s.length).toBe(66);
    const domain = { name: "Test", version: "1", chainId: 8453, verifyingContract: getAddress(token) };
    const types = {
      Permit: [
        { name: "owner", type: "address" }, { name: "spender", type: "address" },
        { name: "value", type: "uint256" }, { name: "nonce", type: "uint256" },
        { name: "deadline", type: "uint256" },
      ],
    };
    const message = {
      owner: acct.address, spender: getAddress(spender), value: 10n ** 18n, nonce: 0, deadline: 99999999999,
    };
    const sig = r + s.slice(2) + v.toString(16).padStart(2, "0");
    const rec = verifyTypedData(domain, types, message, sig);
    expect(rec.toLowerCase()).toBe(acct.address.toLowerCase());
  });

  it("permit single signature length", async () => {
    const acct = new Wallet("0x" + "22".repeat(32));
    const sig = await signPermitSingle(acct, {
      chainId: 8453, token: "0x" + "ab".repeat(20), spender: "0x" + "cd".repeat(20),
      amount: 10n ** 18n, expiration: 99999999, nonce: 0, sigDeadline: 99999999999,
    });
    // 65 bytes = 130 hex chars + "0x"
    expect(sig.length).toBe(132);
  });
});

describe("constants / config", () => {
  it("private relays", () => {
    expect(PrivateRelays.FLASHBOTS_FAST.startsWith("https://")).toBe(true);
    expect(PrivateRelays.BSC_48CLUB.startsWith("https://")).toBe(true);
  });

  it("permit2 address checksum", () => {
    expect(getAddress(PERMIT2_ADDRESS)).toBe(PERMIT2_ADDRESS);
  });

  it("min_out clamps to nonzero", () => {
    expect(Swap.minOut(1n, 50)).toBe(1n);
    expect(Swap.minOut(0n, 50)).toBe(0n);
    expect(Swap.minOut(1_000_000n, 50)).toBe(995_000n);
  });
});

describe("client", () => {
  const OLD = { ...process.env };
  beforeEach(() => {
    delete process.env.SALLY_RPC_URL;
    delete process.env.SALLY_PRIVATE_RPC_URL;
    delete process.env.SALLY_PRIVATE_KEY;
    delete process.env.SALLY_MNEMONIC;
  });
  afterEach(() => {
    process.env = { ...OLD };
  });

  it("config error without rpc", () => {
    expect(() => new SallyClient("base")).toThrow(SallyConfigError);
  });

  it("with_account isolated state", () => {
    const c = new SallyClient("base", "http://127.0.0.1:9");
    const c2 = c.withAccount("0x" + "22".repeat(32));
    expect(c2.address).not.toBeNull();
    expect(c2.account).not.toBe(c.account);
  });

  it("write methods encode against ABI", async () => {
    process.env.SALLY_PRIVATE_KEY = "0x" + "11".repeat(32);
    const c = new SallyClient("base", "http://127.0.0.1:9"); // never connects
    const me = c.address!;
    let n = 0;
    // Fake send: encode args against the ABI (validates count + types), no network.
    (c as any).send = async (fn: any, args: any[]) => {
      await fn.populateTransaction(...args); // full ABI arg-count + type validation
      n += 1;
      return { status: 1 };
    };
    const W = Base.WETH, U = Base.USDC;
    const A = 10n ** 15n;
    const DL = 99999999999;
    const npm = "0x03a520b32C04BF3bEEf7BEb72E919cf822Ed34f1";
    const key32 = "0x" + "00".repeat(32);

    const calls: (() => Promise<any>)[] = [
      () => c.liquidity.addV2(4, W, U, A, A, { deadline: DL, approve: false }),
      () => c.liquidity.addV3(0, W, U, 3000, -887220, 887220, A, A, { deadline: DL, approve: false }),
      () => c.liquidity.addV4(0, [W, U, 3000, 60, ZERO], -887220, 887220, A, A, A, A, A, { deadline: DL, approve: false }),
      () => c.liquidity.addSlipstream(1, W, U, 100, -887200, 887200, A, A, { deadline: DL, approve: false }),
      () => c.liquidity.increaseV3(npm, 1n, A, A, { deadline: DL }),
      () => c.liquidity.decreaseV3(npm, 1n, A, { deadline: DL }),
      () => c.liquidity.increaseV4(npm, 1n, A, A, A, A, A, { deadline: DL }),
      () => c.liquidity.decreaseV4(npm, 1n, A, A, A, { deadline: DL }),
      () => c.liquidity.removeV2(4, W, U, A, { deadline: DL }),
      () => c.liquidity.lockV2(W, A, 7),
      () => c.liquidity.lockV3(npm, 1n, 7),
      () => c.liquidity.lockV4(npm, 1n, 7),
      () => c.liquidity.unlockV2(key32),
      () => c.liquidity.unlockV3(npm, 1n),
      () => c.liquidity.unlockV4(npm, 1n),
      () => c.liquidity.claimFeesV3(npm, 1n),
      () => c.liquidity.claimFeesV4(npm, 1n),
      () => c.liquidity.claimFeesV3Locked(1n, me, U),
      () => c.liquidity.claimFeesV4Locked(npm, 1n, me),
      () => c.liquidity.massClaimFees([npm], [1n], U),
      () => c.liquidity.harvestOp(0, "0x"),
      () => c.liquidity.claimBatchFees([U]),
      () => c.liquidity.claimReferralFees([U]),
      () => c.fees.claimReferral([U]),
      () => c.fees.claimBatch([U]),
    ];
    for (const call of calls) await call();
    expect(n).toBe(calls.length);
  });
});
