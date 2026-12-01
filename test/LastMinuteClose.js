const { expect } = require("chai");
const { ethers, upgrades } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

const SHARE = 1_000_000n; // 1 share pays $1 of 6-decimal USDG if its dollar wins
const CLOSE_8 = 20_050_000_000n; // $200.50 on an 8-decimal Chainlink equity feed
const CLOSE_6 = 200_500_000n; // the same print scaled to CLMSR's 6 decimals

function usd(amount) {
  const sign = amount < 0n ? "-" : "";
  const abs = amount < 0n ? -amount : amount;
  const whole = abs / 1_000_000n;
  const frac = (abs % 1_000_000n).toString().padStart(6, "0");
  return `${sign}$${whole}.${frac}`;
}

async function cashWeek(lens) {
  const now = BigInt(await time.latest());
  const mondays = [
    [2026, 10, 19],
    [2026, 10, 26],
    [2026, 11, 2],
    [2026, 11, 9],
    [2026, 11, 16],
  ];
  for (const [year, month, day] of mondays) {
    const session = await lens.window(year, month, day);
    if (session.startTimestamp > now + 120n) return session;
  }
  throw new Error("no future cash week");
}

describe("Last-minute Friday close", function () {
  it("pays the winning dollar and nothing for the next one when the bet is placed at 16:00", async function () {
    const [owner, early, right, wrong] = await ethers.getSigners();

    const usdg = await ethers.deployContract("MockERC20", ["USDG", "USDG", 6]);
    const math = await (await ethers.deployContract("FixedPointMathU")).getAddress();
    const libraries = {
      FixedPointMathU: math,
      LazyMulSegmentTree: await (await ethers.getContractFactory("LazyMulSegmentTree", { libraries: { FixedPointMathU: math } })).deploy().then((tree) => tree.getAddress()),
    };
    const position = await upgrades.deployProxy(await ethers.getContractFactory("CLMSRPosition"), [ethers.ZeroAddress], {
      kind: "uups",
    });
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

    const lens = await ethers.deployContract("CashSessionLens");
    const session = await cashWeek(lens);
    // Five whole-dollar buckets, $198 up to but not including $203.
    await core.createMarket(198, 203, 1, session.startTimestamp, session.endTimestamp, session.settlementTimestamp, ethers.parseEther("1"), ethers.ZeroAddress);
    await core.setMarketActive(1, true);

    const fund = async (signer, amount) => {
      await usdg.mint(signer.address, amount);
      await usdg.connect(signer).approve(await core.getAddress(), amount);
    };
    await fund(early, 20n * SHARE);
    await fund(right, 20n * SHARE);
    await fund(wrong, 20n * SHARE);

    await time.increaseTo(session.startTimestamp);
    const freshCost = await core.calculateOpenCost(1, 200, 201, SHARE);

    // Move the $200 bucket during the week so the last-minute price is the crowded one.
    await core.connect(early).openPosition(1, 200, 201, 3n * SHARE, 20n * SHARE);

    const crowdedCost = await core.calculateOpenCost(1, 200, 201, SHARE);
    const quietCost = await core.calculateOpenCost(1, 201, 202, SHARE);

    const feed = await ethers.deployContract("MockChainlinkFeed");
    const token = await ethers.deployContract("MockStockToken");
    const settler = await ethers.deployContract("ChainlinkSettler", [
      await core.getAddress(),
      ethers.ZeroAddress,
      await usdg.getAddress(),
    ]);
    await settler.register(1, await feed.getAddress(), await token.getAddress(), session.endTimestamp, 0);
    await feed.setRound(1, CLOSE_8, session.endTimestamp - 30n);
    await feed.setRound(2, CLOSE_8 + 50_000_000n, session.endTimestamp + 1n);
    await core.transferOwnership(await settler.getAddress());

    // The closing print is already on the feed, and settlement is still refused while the session is open.
    await expect(settler.settle(1, 1)).to.be.revertedWithCustomError(core, "SettlementTooEarly");

    const openedId = async (tx) => {
      const receipt = await tx.wait();
      for (const log of receipt.logs) {
        try {
          const parsed = core.interface.parseLog(log);
          if (parsed && parsed.name === "PositionOpened") return parsed.args.positionId;
        } catch {}
      }
      throw new Error("PositionOpened missing");
    };

    // One second before the close, then the closing block itself. The following block is too late.
    await time.setNextBlockTimestamp(session.endTimestamp - 1n);
    const rightBefore = await usdg.balanceOf(right.address);
    const rightId = await openedId(await core.connect(right).openPosition(1, 200, 201, SHARE, 20n * SHARE));
    const rightCost = rightBefore - (await usdg.balanceOf(right.address));
    expect(rightCost).to.equal(crowdedCost);

    const quietAtClose = await core.calculateOpenCost(1, 201, 202, SHARE);
    await time.setNextBlockTimestamp(session.endTimestamp);
    const wrongBefore = await usdg.balanceOf(wrong.address);
    const wrongId = await openedId(await core.connect(wrong).openPosition(1, 201, 202, SHARE, 20n * SHARE));
    const wrongCost = wrongBefore - (await usdg.balanceOf(wrong.address));
    expect(wrongCost).to.equal(quietAtClose);

    await time.increaseTo(session.settlementTimestamp);
    await expect(core.connect(right).openPosition(1, 200, 201, SHARE, 20n * SHARE)).to.be.revertedWithCustomError(core, "MarketExpired");

    await settler.settle(1, 1);
    const settled = await core.getMarket(1);
    expect(settled.settlementValue).to.equal(CLOSE_6);
    expect(settled.settlementTick).to.equal(200n);

    const rightPayout = await core.connect(right).claimPayout.staticCall(rightId);
    const wrongPayout = await core.connect(wrong).claimPayout.staticCall(wrongId);
    await core.connect(right).claimPayout(rightId);
    await core.connect(wrong).claimPayout(wrongId);

    console.log("fresh $200 share", usd(freshCost));
    console.log("last-minute $200 share", usd(rightCost), "quote", usd(crowdedCost));
    console.log("last-minute $201 share", usd(wrongCost), "quote", usd(quietCost));
    console.log("payout $200", usd(rightPayout), "profit", usd(rightPayout - rightCost));
    console.log("payout $201", usd(wrongPayout), "profit", usd(wrongPayout - wrongCost));

    expect(rightCost).to.be.gt(freshCost);
    expect(rightCost).to.be.lt(SHARE);
    expect(wrongCost).to.be.lt(rightCost);
    expect(rightPayout).to.equal(SHARE);
    expect(wrongPayout).to.equal(0n);
    expect(await usdg.balanceOf(owner.address)).to.equal(0n);
  });
});
