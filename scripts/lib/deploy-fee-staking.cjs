/**
 * Shared helpers: 0.5% fee policy, ProtocolFeeRouter, Synthetix-style StakingRewards, bounty seed.
 */
async function deployFeeStakingStack(hre, { usdgAddr, deployer, treasury }) {
  const feePolicy = await (
    await hre.ethers.deployContract("PercentFeePolicy50bps")
  ).waitForDeployment();
  const feePolicyAddr = await feePolicy.getAddress();

  const mon = await (
    await hre.ethers.deployContract("MockERC20", ["Mondaze", "MON", 18])
  ).waitForDeployment();
  const monAddr = await mon.getAddress();

  const feeRouter = await (
    await hre.ethers.deployContract("ProtocolFeeRouter", [usdgAddr, treasury, deployer.address])
  ).waitForDeployment();
  const feeRouterAddr = await feeRouter.getAddress();

  const staking = await (
    await hre.ethers.deployContract("StakingRewards", [
      deployer.address,
      feeRouterAddr,
      usdgAddr,
      monAddr,
    ])
  ).waitForDeployment();
  const stakingAddr = await staking.getAddress();
  await (await feeRouter.setStakingRewards(stakingAddr)).wait();

  // Seed stake token for testnet demos
  const monMint = hre.ethers.parseEther("1000000");
  await (await mon.mint(deployer.address, monMint)).wait();

  return {
    feePolicyAddr,
    monAddr,
    feeRouterAddr,
    stakingAddr,
    feeBps: 50,
    stakerShareBps: 5000,
  };
}

module.exports = { deployFeeStakingStack };
