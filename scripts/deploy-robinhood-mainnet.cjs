/**
 * Deploy CLMSR stack on Robinhood Chain mainnet with real Paxos USDG.
 * - No MON / StakingRewards (fees → deployer treasury)
 * - Real Chainlink equity feeds + real Robinhood stock tokens
 * - Markets created with α = 250 (no USDG liquidity seed)
 * - Settlement bounty pot left empty (optional fund later)
 *
 * Usage: npx hardhat run scripts/deploy-robinhood-mainnet.cjs --network robinhood
 */
const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

const USDG_MAINNET = "0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168";
const BAND_HALF = 8n;
/** CLMSR α — 250 WAD; traders fund the pot, no seed required. */
const LIQUIDITY = hre.ethers.parseEther("250");

/** Chainlink equity proxies (feeds-robinhood-mainnet.json) + RH stock tokens. */
const SYMBOLS = [
  {
    symbol: "NVDA",
    seedCents: 18000,
    feed: "0x379EC4f7C378F34a1B47E4F3cbeBCbAC3E8E9F15",
    stockToken: "0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC",
  },
  {
    symbol: "AAPL",
    seedCents: 25000,
    feed: "0x6B22A786bAa607d76728168703a39Ea9C99f2cD0",
    stockToken: "0xaF3D76f1834A1d425780943C99Ea8A608f8a93f9",
  },
  {
    symbol: "TSLA",
    seedCents: 35000,
    feed: "0x4A1166a659A55625345e9515b32adECea5547C38",
    stockToken: "0x322F0929c4625eD5bAd873c95208D54E1c003b2d",
  },
  {
    symbol: "MSFT",
    seedCents: 42000,
    feed: "0x45C3C877C15E6BA2EBB19eA114Ea508d14C1Af2E",
    stockToken: "0xe93237C50D904957Cf27E7B1133b510C669c2e74",
  },
  {
    symbol: "AMZN",
    seedCents: 20000,
    feed: "0xD5a1508ceD74c084eBf3cBe853e2C968fB2a651C",
    stockToken: "0x12f190a9F9d7D37a250758b26824B97CE941bF54",
  },
];

async function resolveCashWeek(lens) {
  const now = BigInt(Math.floor(Date.now() / 1000));
  const base = new Date();
  let lastErr;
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
    const monday = {
      year: Number(parts.year),
      month: Number(parts.month),
      day: Number(parts.day),
    };
    try {
      const session = await lens.window(monday.year, monday.month, monday.day);
      if (session.endTimestamp + 3600n >= now) return { monday, session };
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
  if (Number(network.chainId) !== 4663) {
    throw new Error(`Expected Robinhood mainnet (4663), got ${network.chainId}`);
  }
  console.log("Network", network.chainId.toString(), "deployer", deployer.address);

  const bal = await hre.ethers.provider.getBalance(deployer.address);
  console.log("ETH balance", hre.ethers.formatEther(bal));
  if (bal === 0n) throw new Error("Deployer has 0 ETH on Robinhood mainnet — fund the wallet first.");

  const usdgCode = await hre.ethers.provider.getCode(USDG_MAINNET);
  if (!usdgCode || usdgCode === "0x") {
    throw new Error(`USDG not found at ${USDG_MAINNET} on mainnet`);
  }

  for (const item of SYMBOLS) {
    const feedCode = await hre.ethers.provider.getCode(item.feed);
    const stockCode = await hre.ethers.provider.getCode(item.stockToken);
    if (!feedCode || feedCode === "0x") throw new Error(`${item.symbol} Chainlink feed missing: ${item.feed}`);
    if (!stockCode || stockCode === "0x") throw new Error(`${item.symbol} stock token missing: ${item.stockToken}`);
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

  console.log("Deploying CLMSRMarketCore (paymentToken = mainnet USDG)…");
  const core = await hre.upgrades.deployProxy(
    await hre.ethers.getContractFactory("CLMSRMarketCore", { libraries }),
    [USDG_MAINNET, positionAddr],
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

  console.log("Deploying fee policy only (no staking / MON)…");
  const feePolicy = await (await hre.ethers.deployContract("PercentFeePolicy50bps")).waitForDeployment();
  const feePolicyAddr = await feePolicy.getAddress();
  // Trade fees go to deployer until staking is wired later.
  await (await core.setFeeRecipient(deployer.address)).wait();

  console.log("Deploying ChainlinkSettler…");
  const settler = await (
    await hre.ethers.deployContract("ChainlinkSettler", [coreAddr, hre.ethers.ZeroAddress, USDG_MAINNET])
  ).waitForDeployment();
  const settlerAddr = await settler.getAddress();

  const lens = await (await hre.ethers.deployContract("CashSessionLens")).waitForDeployment();
  const lensAddr = await lens.getAddress();
  const { monday, session } = await resolveCashWeek(lens);
  console.log("Cash week", monday, {
    start: session.startTimestamp.toString(),
    end: session.endTimestamp.toString(),
    settle: session.settlementTimestamp.toString(),
  });

  const nowSec = BigInt(Math.floor(Date.now() / 1000));
  const tradeStart =
    session.startTimestamp > nowSec && nowSec + 60n < session.endTimestamp
      ? nowSec
      : session.startTimestamp;
  console.log(
    "Trade start",
    tradeStart.toString(),
    tradeStart === nowSec ? "(now — weekend open)" : "(Monday open)",
  );

  const markets = {};
  for (const item of SYMBOLS) {
    const dollar = await yahooFloor(item.symbol, item.seedCents);
    const minTick = dollar - BAND_HALF;
    const maxTick = dollar + BAND_HALF + 1n;
    console.log(
      `Creating ${item.symbol} market band $${minTick}–$${maxTick - 1n} (mark ~$${dollar}) α=250`,
    );

    const args = [
      minTick,
      maxTick,
      1,
      tradeStart,
      session.endTimestamp,
      session.settlementTimestamp,
      LIQUIDITY,
      feePolicyAddr,
    ];
    const marketId = await core.createMarket.staticCall(...args);
    const receipt = await (await core.createMarket(...args)).wait();
    await (await core.setMarketActive(marketId, true)).wait();
    await (
      await settler.register(marketId, item.feed, item.stockToken, session.endTimestamp, 0)
    ).wait();

    markets[item.symbol] = {
      marketId: marketId.toString(),
      minTick: minTick.toString(),
      maxTick: maxTick.toString(),
      markDollar: dollar.toString(),
      txHash: receipt.hash,
      feePolicy: feePolicyAddr,
      feed: item.feed,
      stockToken: item.stockToken,
    };
  }

  console.log("Transferring core ownership to settler…");
  await (await core.transferOwnership(settlerAddr)).wait();

  const out = {
    chainId: 4663,
    network: "robinhood",
    deployedAt: new Date().toISOString(),
    deployer: deployer.address,
    usdg: USDG_MAINNET,
    usdgKind: "PaxosUSDG",
    fees: {
      tradeFeeBps: 50,
      stakerShareBps: 0,
      settlementBountyUsdg: "1",
      feeRecipient: deployer.address,
    },
    contracts: {
      fixedPointMathU: mathAddr,
      lazyMulSegmentTree: treeAddr,
      clmsrPosition: positionAddr,
      clmsrMarketCore: coreAddr,
      clmsrMarketManager: managerAddr,
      chainlinkSettler: settlerAddr,
      cashSessionLens: lensAddr,
      percentFeePolicy50bps: feePolicyAddr,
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
      "Robinhood mainnet. Real USDG. Real Chainlink equity feeds + RH stock tokens. 0.5% trade fee → deployer (staking/MON not deployed). α=250, no USDG seed. Settlement bounty optional.",
  };

  const targets = [
    path.join(__dirname, "..", "deployments", "robinhood-mainnet.json"),
    path.join(__dirname, "..", "lib", "deployments", "robinhood-mainnet.json"),
    path.join(__dirname, "..", "settlement-bot", "config", "robinhood-mainnet.json"),
  ];
  for (const file of targets) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify(out, null, 2)}\n`);
    console.log("Wrote", file);
  }

  console.log(JSON.stringify({ core: coreAddr, position: positionAddr, settler: settlerAddr, markets }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
