const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

const HEARTBEAT = 86_400;
const CLOSE_PRICE = 20_050_000_000n; // $200.50 at 8 decimals
const SETTLEMENT = 200_500_000n; // $200.50 at 6 decimals

async function deploy() {
  const [deployer] = await ethers.getSigners();
  const feed = await ethers.deployContract("MockChainlinkFeed");
  const sequencer = await ethers.deployContract("MockSequencerFeed");
  const token = await ethers.deployContract("MockStockToken");
  const usdg = await ethers.deployContract("MockERC20", ["USDG", "USDG", 6]);
  const core = await ethers.deployContract("MockCLMSRCore");
  const settler = await ethers.deployContract("ChainlinkSettler", [
    await core.getAddress(),
    await sequencer.getAddress(),
    await usdg.getAddress(),
  ]);
  const end = (await time.latest()) + 1800;
  await settler.register(1, await feed.getAddress(), await token.getAddress(), end, 0);
  return { feed, sequencer, token, usdg, core, settler, end, deployer };
}

describe("ChainlinkSettler", function () {
  it("pins the Chainlink Robinhood equity proxies", async function () {
    const reader = await ethers.deployContract("ChainlinkEquityFeedsReader");
    expect(await reader.decimals()).to.equal(8);
    expect(await reader.heartbeat()).to.equal(HEARTBEAT);
    expect(await reader.aapl()).to.equal("0x6B22A786bAa607d76728168703a39Ea9C99f2cD0");
    expect(await reader.nvda()).to.equal("0x379EC4f7C378F34a1B47E4F3cbeBCbAC3E8E9F15");
    expect(await reader.tsla()).to.equal("0x4A1166a659A55625345e9515b32adECea5547C38");
    expect(await reader.spy()).to.equal("0x319724394D3A0e3669269846abE664Cd621f9f6A");
  });

  it("creates and registers the next market while owning the core", async function () {
    const [deployer] = await ethers.getSigners();
    const feed = await ethers.deployContract("MockChainlinkFeed");
    const sequencer = await ethers.deployContract("MockSequencerFeed");
    const token = await ethers.deployContract("MockStockToken");
    const usdg = await ethers.deployContract("MockERC20", ["USDG", "USDG", 6]);
    const core = await ethers.deployContract("MockCLMSRCore");
    const settler = await ethers.deployContract("ChainlinkSettler", [
      await core.getAddress(),
      await sequencer.getAddress(),
      await usdg.getAddress(),
    ]);
    const start = BigInt(await time.latest());
    const nextEnd = start + 7n * 24n * 3600n;
    const settleAt = nextEnd + 1n;
    const tx = await settler.createAndRegister(
      200,
      217,
      1,
      start,
      nextEnd,
      settleAt,
      ethers.parseEther("1"),
      ethers.ZeroAddress,
      await feed.getAddress(),
      await token.getAddress(),
      0,
    );
    await expect(tx)
      .to.emit(settler, "MarketCreatedAndRegistered")
      .withArgs(1, await feed.getAddress(), await token.getAddress(), start, nextEnd, settleAt, 200, 217);
    expect(await core.lastCreatedMarketId()).to.equal(1n);
    expect(await core.lastActive()).to.equal(true);
    const reg = await settler.markets(1);
    expect(reg.feed).to.equal(await feed.getAddress());
    expect(reg.endTimestamp).to.equal(nextEnd);
    await expect(
      settler.connect(deployer).register(1, await feed.getAddress(), await token.getAddress(), nextEnd, 0),
    ).to.be.revertedWithCustomError(settler, "MarketFeedExists");
  });

  it("settles the last round at or before Friday's close, scaled to 6 decimals", async function () {
    const { feed, core, settler, end } = await deploy();
    const printedAt = (await time.latest()) - 5;
    await feed.setRound(1, CLOSE_PRICE, printedAt);
    await feed.setRound(2, 20_100_000_000n, end + 1);

    await time.increaseTo(end + 1);
    const quoted = await settler.quote(1, 1);
    expect(quoted.settlementValue).to.equal(SETTLEMENT);
    expect(quoted.updatedAt).to.equal(printedAt);

    await expect(settler.settle(1, 1))
      .to.emit(settler, "SettledFromChainlink")
      .withArgs(1, 1, SETTLEMENT, printedAt);
    expect(await core.lastMarketId()).to.equal(1n);
    expect(await core.lastSettlementValue()).to.equal(SETTLEMENT);
  });

  it("rejects an after-close round and an earlier round that is not the close", async function () {
    const { feed, settler, end } = await deploy();
    await feed.setRound(1, CLOSE_PRICE, end - 120);
    await feed.setRound(2, CLOSE_PRICE, end - 30);
    await feed.setRound(3, CLOSE_PRICE, end + 1);
    await time.increaseTo(end + 1);

    await expect(settler.quote(1, 3)).to.be.revertedWithCustomError(settler, "RoundAfterClose");
    await expect(settler.quote(1, 1)).to.be.revertedWithCustomError(settler, "NotClosingRound");
    expect((await settler.quote(1, 2)).settlementValue).to.equal(SETTLEMENT);
  });

  it("rejects a closing round older than the feed heartbeat", async function () {
    const { feed, settler, end } = await deploy();
    await feed.setRound(1, CLOSE_PRICE, end - HEARTBEAT - 1);
    await time.increaseTo(end + 1);
    await expect(settler.quote(1, 1)).to.be.revertedWithCustomError(settler, "StaleRound");
  });

  it("waits until the cash session has ended when no later round exists", async function () {
    const { feed, settler, end } = await deploy();
    const printedAt = await time.latest();
    await feed.setRound(1, CLOSE_PRICE, printedAt);

    await expect(settler.quote(1, 1)).to.be.revertedWithCustomError(settler, "SessionOpen");
    await time.increaseTo(end + 1);
    expect((await settler.quote(1, 1)).settlementValue).to.equal(SETTLEMENT);
  });

  it("rejects a paused stock oracle, a down sequencer, and a grace-period recovery", async function () {
    const { feed, sequencer, token, settler, end } = await deploy();
    await feed.setRound(1, CLOSE_PRICE, end - 60);
    await feed.setRound(2, CLOSE_PRICE, end + 1);
    await time.increaseTo(end + 1);

    await token.setPaused(true);
    await expect(settler.quote(1, 1)).to.be.revertedWithCustomError(settler, "OraclePaused");
    await token.setPaused(false);

    await sequencer.set(1, 1);
    await expect(settler.quote(1, 1)).to.be.revertedWithCustomError(settler, "SequencerDown");

    await sequencer.set(0, await time.latest());
    await expect(settler.quote(1, 1)).to.be.revertedWithCustomError(settler, "SequencerGrace");
  });

  it("rejects an incomplete or non-positive round", async function () {
    const { feed, settler, end } = await deploy();
    await feed.setRound(1, 0, end - 60);
    await time.increaseTo(end + 1);
    await expect(settler.quote(1, 1)).to.be.revertedWithCustomError(settler, "InvalidRound");

    await feed.setRound(1, CLOSE_PRICE, end - 60);
    await feed.setAnsweredInRound(1, 0);
    await expect(settler.quote(1, 1)).to.be.revertedWithCustomError(settler, "InvalidRound");
  });

  it("pays a 1 USDG bounty when funded, and still settles when the pot is empty", async function () {
    const { feed, usdg, settler, end, deployer } = await deploy();
    const printedAt = (await time.latest()) - 5;
    await feed.setRound(1, CLOSE_PRICE, printedAt);
    await feed.setRound(2, 20_100_000_000n, end + 1);
    await time.increaseTo(end + 1);

    await expect(settler.settle(1, 1)).to.emit(settler, "SettledFromChainlink");
    expect(await usdg.balanceOf(deployer.address)).to.equal(0n);

    await usdg.mint(deployer.address, 5_000_000n);
    await usdg.approve(await settler.getAddress(), 5_000_000n);
    await settler.fundBounty(5_000_000n);

    // Re-register would fail; use a second market for bounty payout check.
    await settler.register(2, await feed.getAddress(), await (await ethers.deployContract("MockStockToken")).getAddress(), end, 0);
    await feed.setRound(1, CLOSE_PRICE, printedAt);
    await expect(settler.settle(2, 1))
      .to.emit(settler, "BountyPaid")
      .withArgs(deployer.address, 2, 1_000_000n);
    expect(await usdg.balanceOf(deployer.address)).to.equal(1_000_000n);
    expect(await settler.bountyBalance()).to.equal(4_000_000n);
  });
});
