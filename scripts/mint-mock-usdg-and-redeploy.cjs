/**
 * Official Paxos USDG on RH testnet is not mintable by us.
 * Deploy MockERC20 USDG, mint to deployer, redeploy CLMSR stack against it.
 * Also wires 0.5% trade fees → ProtocolFeeRouter (50% stakers / 50% protocol when staking on),
 * Synthetix-style StakingRewards (stake MON, earn USDG), and a 1 USDG settlement bounty pot.
 */
const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const { deployFeeStakingStack } = require("./lib/deploy-fee-staking.cjs");

const BAND_HALF = 8n;
const LIQUIDITY = hre.ethers.parseEther("250");
const MINT_AMOUNT = hre.ethers.parseUnits("100000", 6); // 100,000 USDG
const BOUNTY_SEED = hre.ethers.parseUnits("100", 6); // 100 USDG → 100 settles at 1 USDG each

const SYMBOLS = [
  { symbol: "NVDA", seedCents: 18000 },
  { symbol: "AAPL", seedCents: 25000 },
  { symbol: "TSLA", seedCents: 35000 },
  { symbol: "MSFT", seedCents: 42000 },
  { symbol: "AMZN", seedCents: 20000 },
];

async function resolveCashWeek(lens) {
  const now = BigInt(Math.floor(Date.now() / 1000));
  const base = new Date();
  for (let add = -7; add <= 28; add++) {
    const d = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + add));
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-US", {
        timeZone: "America/New_York",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        weekday: "short",
      })
        .formatToParts(d)
        .map((p) => [p.type, p.value]),
    );
    if (parts.weekday !== "Mon") continue;
    const monday = { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day) };
    try {
      const session = await lens.window(monday.year, monday.month, monday.day);
      if (session.endTimestamp + 3600n >= now) return { monday, session };
    } catch {
      /* try next */
    }
  }
  throw new Error("No cash week window found");
}

async function yahooFloor(symbol, fallbackCents) {
  try {
    const res = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=1d`,
      { headers: { "user-agent": "Mozilla/5.0" } },
    );
    if (!res.ok) throw new Error("yahoo");
    const json = await res.json();
    const mark = Number(json?.chart?.result?.[0]?.meta?.regularMarketPrice);
    if (!Number.isFinite(mark) || mark <= 0) throw new Error("price");
    return BigInt(Math.floor(mark));
  } catch {
    return BigInt(fallbackCents) / 100n;
  }
}

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  const network = await hre.ethers.provider.getNetwork();
  console.log("Network", network.chainId.toString(), "deployer", deployer.address);
  console.log("ETH", hre.ethers.formatEther(await hre.ethers.provider.getBalance(deployer.address)));

  console.log("Deploying MockERC20 USDG…");
  const usdg = await (await hre.ethers.deployContract("MockERC20", ["USDG", "USDG", 6])).waitForDeployment();
  const usdgAddr = await usdg.getAddress();
  await (await usdg.mint(deployer.address, MINT_AMOUNT)).wait();
  console.log("Minted", hre.ethers.formatUnits(MINT_AMOUNT, 6), "USDG to", deployer.address);
  console.log("USDG", usdgAddr, "bal", hre.ethers.formatUnits(await usdg.balanceOf(deployer.address), 6));

  console.log("Deploying libraries…");
  const math = await (await hre.ethers.deployContract("FixedPointMathU")).waitForDeployment();
  const mathAddr = await math.getAddress();
  const tree = await (
    await hre.ethers.getContractFactory("LazyMulSegmentTree", { libraries: { FixedPointMathU: mathAddr } })
  )
    .deploy()
    .then((c) => c.waitForDeployment());
  const treeAddr = await tree.getAddress();
  const libraries = { FixedPointMathU: mathAddr, LazyMulSegmentTree: treeAddr };

  const position = await hre.upgrades.deployProxy(
    await hre.ethers.getContractFactory("CLMSRPosition"),
    [hre.ethers.ZeroAddress],
    { kind: "uups" },
  );
  await position.waitForDeployment();
  const positionAddr = await position.getAddress();

  const core = await hre.upgrades.deployProxy(
    await hre.ethers.getContractFactory("CLMSRMarketCore", { libraries }),
    [usdgAddr, positionAddr],
    { kind: "uups", unsafeAllow: ["external-library-linking", "delegatecall"] },
  );
  await core.waitForDeployment();
  const coreAddr = await core.getAddress();
  await (await position.updateCore(coreAddr)).wait();

  const manager = await (
    await hre.ethers.getContractFactory("CLMSRMarketManager", {
      libraries: { LazyMulSegmentTree: treeAddr },
    })
  )
    .deploy()
    .then((c) => c.waitForDeployment());
  await (await core.setManager(await manager.getAddress())).wait();

  console.log("Deploying fee + staking stack…");
  const feeStack = await deployFeeStakingStack(hre, {
    usdgAddr,
    deployer,
    treasury: deployer.address,
  });
  await (await core.setFeeRecipient(feeStack.feeRouterAddr)).wait();

  const feed = await (await hre.ethers.deployContract("MockChainlinkFeed")).waitForDeployment();
  const feedAddr = await feed.getAddress();
  const stockToken = await (await hre.ethers.deployContract("MockStockToken")).waitForDeployment();
  const settler = await (
    await hre.ethers.deployContract("ChainlinkSettler", [coreAddr, hre.ethers.ZeroAddress, usdgAddr])
  ).waitForDeployment();
  const settlerAddr = await settler.getAddress();

  // Seed settlement bounty (optional; settle works with empty pot).
  await (await usdg.approve(settlerAddr, BOUNTY_SEED)).wait();
  await (await settler.fundBounty(BOUNTY_SEED)).wait();
  console.log("Funded settlement bounty", hre.ethers.formatUnits(BOUNTY_SEED, 6), "USDG");

  const lens = await (await hre.ethers.deployContract("CashSessionLens")).waitForDeployment();
  const { monday, session } = await resolveCashWeek(lens);
  console.log("Cash week", monday);

  const markets = {};
  for (const item of SYMBOLS) {
    const dollar = await yahooFloor(item.symbol, item.seedCents);
    const minTick = dollar - BAND_HALF;
    const maxTick = dollar + BAND_HALF + 1n;
    const args = [
      minTick,
      maxTick,
      1,
      session.startTimestamp,
      session.endTimestamp,
      session.settlementTimestamp,
      LIQUIDITY,
      feeStack.feePolicyAddr,
    ];
    const marketId = await core.createMarket.staticCall(...args);
    const receipt = await (await core.createMarket(...args)).wait();
    await (await core.setMarketActive(marketId, true)).wait();
    await (await settler.register(marketId, feedAddr, await stockToken.getAddress(), session.endTimestamp, 0)).wait();
    const now = BigInt(Math.floor(Date.now() / 1000));
    await (await feed.setRound(marketId, dollar * 100_000_000n, now)).wait();
    markets[item.symbol] = {
      marketId: marketId.toString(),
      minTick: minTick.toString(),
      maxTick: maxTick.toString(),
      markDollar: dollar.toString(),
      txHash: receipt.hash,
      feePolicy: feeStack.feePolicyAddr,
    };
    console.log(item.symbol, "market", marketId.toString());
  }

  await (await core.transferOwnership(settlerAddr)).wait();

  const out = {
    chainId: Number(network.chainId),
    network: "robinhoodTestnet",
    deployedAt: new Date().toISOString(),
    deployer: deployer.address,
    usdg: usdgAddr,
    usdgKind: "MockERC20",
    paxosUsdgTestnet: "0x7E955252E15c84f5768B83c41a71F9eba181802F",
    fees: {
      tradeFeeBps: feeStack.feeBps,
      stakerShareBps: feeStack.stakerShareBps,
      settlementBountyUsdg: "1",
      bountySeedUsdg: hre.ethers.formatUnits(BOUNTY_SEED, 6),
    },
    contracts: {
      fixedPointMathU: mathAddr,
      lazyMulSegmentTree: treeAddr,
      clmsrPosition: positionAddr,
      clmsrMarketCore: coreAddr,
      clmsrMarketManager: await manager.getAddress(),
      chainlinkSettler: settlerAddr,
      mockChainlinkFeed: feedAddr,
      mockStockToken: await stockToken.getAddress(),
      cashSessionLens: await lens.getAddress(),
      mockUsdg: usdgAddr,
      percentFeePolicy50bps: feeStack.feePolicyAddr,
      protocolFeeRouter: feeStack.feeRouterAddr,
      stakingRewards: feeStack.stakingAddr,
      monToken: feeStack.monAddr,
    },
    session: {
      monday,
      startTimestamp: session.startTimestamp.toString(),
      endTimestamp: session.endTimestamp.toString(),
      settlementTimestamp: session.settlementTimestamp.toString(),
    },
    markets,
    notes:
      "0.5% trade fee via PercentFeePolicy50bps; feeRecipient=ProtocolFeeRouter (50% stakers / 50% protocol when staking enabled). Stake MON, earn USDG (Synthetix StakingRewards). Settlement pays 1 USDG bounty when pot funded. Mock USDG is mintable.",
  };

  const dir = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "robinhood-testnet.json"), `${JSON.stringify(out, null, 2)}\n`);
  const libCopy = path.join(__dirname, "..", "lib", "deployments", "robinhood-testnet.json");
  fs.mkdirSync(path.dirname(libCopy), { recursive: true });
  fs.writeFileSync(libCopy, `${JSON.stringify(out, null, 2)}\n`);

  // Point UI at mintable mock USDG
  const tokensPath = path.join(__dirname, "..", "lib", "tokens.ts");
  fs.writeFileSync(
    tokensPath,
    `/** Mock USDG on Robinhood Chain Testnet (deployer-mintable). Official Paxos testnet USDG: 0x7E955252E15c84f5768B83c41a71F9eba181802F */\nexport const USDG_ADDRESS = "${usdgAddr}" as const;\nexport const USDG_DECIMALS = 6;\nexport const PAXOS_USDG_TESTNET = "0x7E955252E15c84f5768B83c41a71F9eba181802F" as const;\n`,
  );

  console.log("Done. Core", coreAddr, "USDG", usdgAddr);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
