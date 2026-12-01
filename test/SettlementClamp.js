const { expect } = require("chai");
const { ethers, upgrades } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

/**
 * Out-of-band Friday closes must still settle: clamp to the edge bucket.
 * Band is [minTick, maxTick) with tickSpacing 1 — same shape as Robinhood deploy.
 */
describe("Settlement band clamp", function () {
  async function deployBand() {
    const usdg = await ethers.deployContract("MockERC20", ["USDG", "USDG", 6]);
    const math = await (await ethers.deployContract("FixedPointMathU")).getAddress();
    const libraries = {
      FixedPointMathU: math,
      LazyMulSegmentTree: await (
        await ethers.getContractFactory("LazyMulSegmentTree", {
          libraries: { FixedPointMathU: math },
        })
      )
        .deploy()
        .then((tree) => tree.getAddress()),
    };
    const position = await upgrades.deployProxy(
      await ethers.getContractFactory("CLMSRPosition"),
      [ethers.ZeroAddress],
      { kind: "uups" },
    );
    const core = await upgrades.deployProxy(
      await ethers.getContractFactory("CLMSRMarketCore", { libraries }),
      [await usdg.getAddress(), await position.getAddress()],
      { kind: "uups", unsafeAllow: ["external-library-linking", "delegatecall"] },
    );
    await position.updateCore(await core.getAddress());
    const manager = await ethers.getContractFactory("CLMSRMarketManager", {
      libraries: { LazyMulSegmentTree: libraries.LazyMulSegmentTree },
    });
    await core.setManager(await (await manager.deploy()).getAddress());

    const now = BigInt(await time.latest());
    const start = now + 10n;
    const end = start + 100n;
    const settleAt = end + 1n;
    const minTick = 200n;
    const maxTick = 218n; // exclusive → tradeable $200–$217
    const alpha = 10n ** 18n;

    const marketId = await core.createMarket.staticCall(
      minTick,
      maxTick,
      1,
      start,
      end,
      settleAt,
      alpha,
      ethers.ZeroAddress,
    );
    await (
      await core.createMarket(minTick, maxTick, 1, start, end, settleAt, alpha, ethers.ZeroAddress)
    ).wait();
    await (await core.setMarketActive(marketId, true)).wait();

    return { core, marketId, minTick, maxTick, settleAt };
  }

  it("clamps a close below the band to minTick", async function () {
    const { core, marketId, minTick, settleAt } = await deployBand();
    await time.increaseTo(settleAt);
    // $199.40 → tick 199 → clamp to 200
    await (await core.settleMarket(marketId, 199_400_000n)).wait();
    const m = await core.getMarket(marketId);
    expect(m.settled).to.equal(true);
    expect(m.settlementTick).to.equal(minTick);
    expect(m.settlementValue).to.equal(199_400_000n);
  });

  it("clamps a close at/above exclusive maxTick to the top bucket", async function () {
    const { core, marketId, maxTick, settleAt } = await deployBand();
    await time.increaseTo(settleAt);
    // $218.00 → tick 218 == maxTick → clamp to 217
    await (await core.settleMarket(marketId, 218_000_000n)).wait();
    const m = await core.getMarket(marketId);
    expect(m.settled).to.equal(true);
    expect(m.settlementTick).to.equal(maxTick - 1n);
    expect(m.settlementValue).to.equal(218_000_000n);
  });

  it("keeps an in-band close unchanged", async function () {
    const { core, marketId, settleAt } = await deployBand();
    await time.increaseTo(settleAt);
    await (await core.settleMarket(marketId, 209_500_000n)).wait();
    const m = await core.getMarket(marketId);
    expect(m.settlementTick).to.equal(209n);
    expect(m.settlementValue).to.equal(209_500_000n);
  });
});
