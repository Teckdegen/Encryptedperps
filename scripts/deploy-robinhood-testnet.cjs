/**
 * Deploy CLMSR stack + mock Chainlink feed on Robinhood Chain Testnet.
 * Writes deployments/robinhood-testnet.json for the UI.
 *
 * Usage: npx hardhat run scripts/deploy-robinhood-testnet.cjs --network robinhoodTestnet
 */
const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const { deployFeeStakingStack } = require("./lib/deploy-fee-staking.cjs");

const USDG_TESTNET = "0x7E955252E15c84f5768B83c41a71F9eba181802F";
const BAND_HALF = 8n;
/** CLMSR α — 250 scored best for ±$8 bands / retail ticket sizes (see session notes). */
const LIQUIDITY = hre.ethers.parseEther("250");
const BOUNTY_SEED = hre.ethers.parseUnits("100", 6);

const SYMBOLS = [
  { symbol: "NVDA", seedCents: 18000 }, // $180.00 in cents for 8-dec later
  { symbol: "AAPL", seedCents: 25000 },
  { symbol: "TSLA", seedCents: 35000 },
  { symbol: "MSFT", seedCents: 42000 },
  { symbol: "AMZN", seedCents: 20000 },
];

/** Walk upcoming Mondays until CashSessionLens accepts a window still open / soon. */
async function resolveCashWeek(lens) {
  const now = BigInt(Math.floor(Date.now() / 1000));
  const candidates = [];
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
    candidates.push({
      year: Number(parts.year),
      month: Number(parts.month),
      day: Number(parts.day),
    });
  }

  let lastErr;
  for (const monday of candidates) {
    try {
      const session = await lens.window(monday.year, monday.month, monday.day);
      // Prefer a week whose Friday close is still ahead (or very recent).
      if (session.endTimestamp + 3600n >= now) {
        return { monday, session };
      }
      lastErr = new Error(`week already closed ${monday.year}-${monday.month}-${monday.day}`);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("No cash week window found");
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

  const bal = await hre.ethers.provider.getBalance(deployer.address);
  console.log("ETH balance", hre.ethers.formatEther(bal));
  if (bal === 0n) throw new Error("Deployer has 0 ETH on Robinhood testnet — fund the wallet first.");

  const usdgCode = await hre.ethers.provider.getCode(USDG_TESTNET);
  if (!usdgCode || usdgCode === "0x") {
    throw new Error(`USDG not found at ${USDG_TESTNET} on this network`);
  }

  console.log("Deploying libraries…");
  const math = await (await hre.ethers.deployContract("FixedPointMathU")).waitForDeployment();
  const mathAddr = await math.getAddress();
  const tree = await (
    await hre.ethers.getContractFactory("LazyMulSegmentTree", {
      libraries: { FixedPointMathU: mathAddr },
    })
  )
    .deploy()
    .then((c) => c.waitForDeployment());
  const treeAddr = await tree.getAddress();
  const libraries = { FixedPointMathU: mathAddr, LazyMulSegmentTree: treeAddr };

  console.log("Deploying CLMSRPosition…");
  const position = await hre.upgrades.deployProxy(
    await hre.ethers.getContractFactory("CLMSRPosition"),
    [hre.ethers.ZeroAddress],
    { kind: "uups" },
  );
  await position.waitForDeployment();
  const positionAddr = await position.getAddress();

  console.log("Deploying CLMSRMarketCore…");
  const core = await hre.upgrades.deployProxy(
    await hre.ethers.getContractFactory("CLMSRMarketCore", { libraries }),
    [USDG_TESTNET, positionAddr],
    { kind: "uups", unsafeAllow: ["external-library-linking", "delegatecall"] },
  );
  await core.waitForDeployment();
  const coreAddr = await core.getAddress();
  await (await position.updateCore(coreAddr)).wait();

  console.log("Deploying manager…");
  const manager = await (
    await hre.ethers.getContractFactory("CLMSRMarketManager", {
      libraries: { LazyMulSegmentTree: treeAddr },
    })
  )
    .deploy()
    .then((c) => c.waitForDeployment());
  const managerAddr = await manager.getAddress();
  await (await core.setManager(managerAddr)).wait();

  console.log("Deploying fee + staking stack…");
  const feeStack = await deployFeeStakingStack(hre, {
    usdgAddr: USDG_TESTNET,
    deployer,
    treasury: deployer.address,
  });
  await (await core.setFeeRecipient(feeStack.feeRouterAddr)).wait();

  console.log("Deploying mock oracle stack…");
  const feed = await (await hre.ethers.deployContract("MockChainlinkFeed")).waitForDeployment();
  const feedAddr = await feed.getAddress();
  const stockToken = await (await hre.ethers.deployContract("MockStockToken")).waitForDeployment();
  const stockTokenAddr = await stockToken.getAddress();
  const settler = await (
    await hre.ethers.deployContract("ChainlinkSettler", [coreAddr, hre.ethers.ZeroAddress, USDG_TESTNET])
  ).waitForDeployment();
  const settlerAddr = await settler.getAddress();

  const usdg = await hre.ethers.getContractAt("IERC20", USDG_TESTNET);
  // Bounty seed is best-effort on Paxos USDG (may lack balance/allowance).
  try {
    const approveTx = await usdg.approve(settlerAddr, BOUNTY_SEED);
    await approveTx.wait();
    await (await settler.fundBounty(BOUNTY_SEED)).wait();
    console.log("Funded settlement bounty", hre.ethers.formatUnits(BOUNTY_SEED, 6), "USDG");
  } catch (err) {
    console.warn("Skipping bounty seed (need USDG balance):", err.message || err);
  }

  const lens = await (await hre.ethers.deployContract("CashSessionLens")).waitForDeployment();
  const { monday, session } = await resolveCashWeek(lens);
  console.log("Cash week", monday, {
    start: session.startTimestamp.toString(),
    end: session.endTimestamp.toString(),
    settle: session.settlementTimestamp.toString(),
  });

  // 24/7: if cash-week Monday open is still in the future, open trading now
  // (weekend book) while still resolving at this week's Friday close.
  const nowSec = BigInt(Math.floor(Date.now() / 1000));
  const tradeStart =
    session.startTimestamp > nowSec && nowSec + 60n < session.endTimestamp
      ? nowSec
      : session.startTimestamp;
  console.log("Trade start", tradeStart.toString(), tradeStart === nowSec ? "(now — weekend open)" : "(Monday open)");

  const markets = {};
  for (const item of SYMBOLS) {
    const dollar = await yahooFloor(item.symbol, item.seedCents);
    const minTick = dollar - BAND_HALF;
    const maxTick = dollar + BAND_HALF + 1n; // exclusive
    console.log(`Creating ${item.symbol} market band $${minTick}–$${maxTick - 1n} (mark ~$${dollar})`);

    const args = [
      minTick,
      maxTick,
      1,
      tradeStart,
      session.endTimestamp,
      session.settlementTimestamp,
      LIQUIDITY,
      feeStack.feePolicyAddr,
    ];
    const marketId = await core.createMarket.staticCall(...args);
    const receipt = await (await core.createMarket(...args)).wait();
    await (await core.setMarketActive(marketId, true)).wait();
    await (await settler.register(marketId, feedAddr, stockTokenAddr, session.endTimestamp, 0)).wait();

    // Seed a live-ish round ($N.00 at 8 decimals). Settlement still needs the true closing round later.
    const now = BigInt(Math.floor(Date.now() / 1000));
    const price8 = dollar * 100_000_000n;
    await (await feed.setRound(marketId, price8, now)).wait();

    markets[item.symbol] = {
      marketId: marketId.toString(),
      minTick: minTick.toString(),
      maxTick: maxTick.toString(),
      markDollar: dollar.toString(),
      txHash: receipt.hash,
      feePolicy: feeStack.feePolicyAddr,
    };
  }

  console.log("Transferring core ownership to settler…");
  await (await core.transferOwnership(settlerAddr)).wait();

  const out = {
    chainId: Number(network.chainId),
    network: "robinhoodTestnet",
    deployedAt: new Date().toISOString(),
    deployer: deployer.address,
    usdg: USDG_TESTNET,
    fees: {
      tradeFeeBps: feeStack.feeBps,
      stakerShareBps: feeStack.stakerShareBps,
      settlementBountyUsdg: "1",
    },
    contracts: {
      fixedPointMathU: mathAddr,
      lazyMulSegmentTree: treeAddr,
      clmsrPosition: positionAddr,
      clmsrMarketCore: coreAddr,
      clmsrMarketManager: managerAddr,
      chainlinkSettler: settlerAddr,
      mockChainlinkFeed: feedAddr,
      mockStockToken: stockTokenAddr,
      cashSessionLens: await lens.getAddress(),
      percentFeePolicy50bps: feeStack.feePolicyAddr,
      protocolFeeRouter: feeStack.feeRouterAddr,
      stakingRewards: feeStack.stakingAddr,
      monToken: feeStack.monAddr,
    },
    session: {
      monday,
      startTimestamp: tradeStart.toString(),
      endTimestamp: session.endTimestamp.toString(),
      settlementTimestamp: session.settlementTimestamp.toString(),
      cashWeekMondayStart: session.startTimestamp.toString(),
    },
    markets,
    notes:
      "0.5% trade fee; ProtocolFeeRouter splits 50/50 to stakers when staking enabled. Settlement bounty 1 USDG when pot funded. Mock Chainlink on RH testnet.",
  };

  const dir = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "robinhood-testnet.json");
  fs.writeFileSync(file, `${JSON.stringify(out, null, 2)}\n`);
  // UI import path (committed / read by Next)
  const publicCopy = path.join(__dirname, "..", "lib", "deployments", "robinhood-testnet.json");
  fs.mkdirSync(path.dirname(publicCopy), { recursive: true });
  fs.writeFileSync(publicCopy, `${JSON.stringify(out, null, 2)}\n`);

  console.log("Wrote", file);
  console.log("Wrote", publicCopy);
  console.log(JSON.stringify(out.markets, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
