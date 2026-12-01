/**
 * Wire ProtocolFeeRouter + StakingRewards on Robinhood mainnet using the live $MON token.
 * Rewards = USDG. Staking token = MON from Pons.
 *
 * Usage:
 *   PRIVATE_KEY=0x… npx hardhat run scripts/deploy-staking-mainnet.cjs --network robinhood
 */
const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

const MON = "0xb688c08483c7d5261f04adc4ea66da1903c82587";

const DEPLOY_PATHS = [
  path.join(__dirname, "..", "lib", "deployments", "robinhood-mainnet.json"),
  path.join(__dirname, "..", "deployments", "robinhood-mainnet.json"),
  path.join(__dirname, "..", "settlement-bot", "config", "robinhood-mainnet.json"),
];

function loadDeploy() {
  return JSON.parse(fs.readFileSync(DEPLOY_PATHS[0], "utf8"));
}

function persist(patch) {
  for (const file of DEPLOY_PATHS) {
    if (!fs.existsSync(file)) continue;
    const json = JSON.parse(fs.readFileSync(file, "utf8"));
    json.contracts = { ...(json.contracts ?? {}), ...patch.contracts };
    if (patch.fees) json.fees = { ...(json.fees ?? {}), ...patch.fees };
    if (patch.notes) json.notes = patch.notes;
    json.stakingDeployedAt = patch.stakingDeployedAt;
    fs.writeFileSync(file, `${JSON.stringify(json, null, 2)}\n`);
    console.log("Updated", file);
  }
}

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  const deploy = loadDeploy();
  const usdg = deploy.usdg;
  const coreAddr = deploy.contracts.clmsrMarketCore;
  if (!usdg || !coreAddr) throw new Error("missing usdg / clmsrMarketCore in deployment");

  console.log("Deployer", deployer.address);
  console.log("USDG", usdg);
  console.log("MON (staking token)", MON);
  console.log("Core", coreAddr);

  const code = await hre.ethers.provider.getCode(MON);
  if (!code || code === "0x") throw new Error(`no code at MON ${MON}`);

  console.log("Deploying ProtocolFeeRouter…");
  const feeRouter = await (
    await hre.ethers.deployContract("ProtocolFeeRouter", [usdg, deployer.address, deployer.address])
  ).waitForDeployment();
  const feeRouterAddr = await feeRouter.getAddress();
  console.log("ProtocolFeeRouter", feeRouterAddr);

  console.log("Deploying StakingRewards…");
  const staking = await (
    await hre.ethers.deployContract("StakingRewards", [
      deployer.address,
      feeRouterAddr,
      usdg,
      MON,
    ])
  ).waitForDeployment();
  const stakingAddr = await staking.getAddress();
  console.log("StakingRewards", stakingAddr);

  await (await feeRouter.setStakingRewards(stakingAddr)).wait();
  console.log("Fee router → staking rewards linked");

  // Core is owned by ChainlinkSettler — briefly reclaim ownership to set fee recipient.
  const settlerAddr = deploy.contracts.chainlinkSettler;
  const settler = await hre.ethers.getContractAt("ChainlinkSettler", settlerAddr);
  const core = await hre.ethers.getContractAt("CLMSRMarketCore", coreAddr);
  await (await settler.transferCoreOwnership(deployer.address)).wait();
  await (await core.setFeeRecipient(feeRouterAddr)).wait();
  await (await core.transferOwnership(settlerAddr)).wait();
  console.log("Core feeRecipient → ProtocolFeeRouter (ownership returned to settler)");

  persist({
    stakingDeployedAt: new Date().toISOString(),
    contracts: {
      protocolFeeRouter: feeRouterAddr,
      stakingRewards: stakingAddr,
      monToken: MON,
    },
    fees: {
      tradeFeeBps: deploy.fees?.tradeFeeBps ?? 50,
      stakerShareBps: 5000,
      settlementBountyUsdg: deploy.fees?.settlementBountyUsdg ?? "1",
      feeRecipient: feeRouterAddr,
    },
    notes:
      "Robinhood mainnet. Real USDG + Chainlink. $MON staking live — 0.5% trade fee → ProtocolFeeRouter (50% stakers / 50% treasury). α=250.",
  });

  console.log("\nDone.");
  console.log({ feeRouterAddr, stakingAddr, mon: MON });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
