const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("ProtocolFeeRouter + settlement bounty", function () {
  async function fixture() {
    const [owner, treasury, keeper, trader] = await ethers.getSigners();
    const usdg = await ethers.deployContract("MockERC20", ["USDG", "USDG", 6]);
    const mon = await ethers.deployContract("MockERC20", ["MON", "MON", 18]);

    const feeRouter = await ethers.deployContract("ProtocolFeeRouter", [
      await usdg.getAddress(),
      treasury.address,
      owner.address,
    ]);

    const staking = await ethers.deployContract("StakingRewards", [
      owner.address,
      await feeRouter.getAddress(),
      await usdg.getAddress(),
      await mon.getAddress(),
    ]);
    await feeRouter.setStakingRewards(await staking.getAddress());

    return { owner, treasury, keeper, trader, usdg, mon, feeRouter, staking };
  }

  it("sends 100% of fees to protocol when staking is disabled", async function () {
    const { owner, treasury, usdg, feeRouter } = await fixture();
    await feeRouter.setStakingRewards(ethers.ZeroAddress);
    await usdg.mint(await feeRouter.getAddress(), 1_000_000n);
    await feeRouter.distribute();
    expect(await usdg.balanceOf(treasury.address)).to.equal(1_000_000n);
    expect(await usdg.balanceOf(await feeRouter.getAddress())).to.equal(0n);
    void owner;
  });

  it("splits 50/50 to protocol and stakers when staking is enabled", async function () {
    const { treasury, trader, usdg, mon, feeRouter, staking } = await fixture();
    await usdg.mint(await feeRouter.getAddress(), 1_000_000n);
    await mon.mint(trader.address, ethers.parseEther("100"));
    await mon.connect(trader).approve(await staking.getAddress(), ethers.parseEther("100"));
    await staking.connect(trader).stake(ethers.parseEther("100"));

    await feeRouter.distribute();
    expect(await usdg.balanceOf(treasury.address)).to.equal(500_000n);
    expect(await usdg.balanceOf(await staking.getAddress())).to.equal(500_000n);
  });
});
