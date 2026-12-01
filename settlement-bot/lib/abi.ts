/** Minimal ABIs for settlement — no subgraph required. */

export const clmsrMarketCoreAbi = [
  {
    type: "function",
    name: "getMarket",
    stateMutability: "view",
    inputs: [{ name: "marketId", type: "uint256" }],
    outputs: [
      {
        name: "market",
        type: "tuple",
        components: [
          { name: "isActive", type: "bool" },
          { name: "settled", type: "bool" },
          { name: "startTimestamp", type: "uint64" },
          { name: "endTimestamp", type: "uint64" },
          { name: "settlementTick", type: "int256" },
          { name: "minTick", type: "int256" },
          { name: "maxTick", type: "int256" },
          { name: "tickSpacing", type: "int256" },
          { name: "numBins", type: "uint32" },
          { name: "liquidityParameter", type: "uint256" },
          { name: "positionEventsCursor", type: "uint32" },
          { name: "positionEventsEmitted", type: "bool" },
          { name: "settlementValue", type: "int256" },
          { name: "settlementTimestamp", type: "uint64" },
          { name: "feePolicy", type: "address" },
        ],
      },
    ],
  },
] as const;

export const chainlinkSettlerAbi = [
  {
    type: "function",
    name: "markets",
    stateMutability: "view",
    inputs: [{ name: "marketId", type: "uint256" }],
    outputs: [
      { name: "feed", type: "address" },
      { name: "stockToken", type: "address" },
      { name: "endTimestamp", type: "uint64" },
      { name: "maxStaleness", type: "uint32" },
    ],
  },
  {
    type: "function",
    name: "quote",
    stateMutability: "view",
    inputs: [
      { name: "marketId", type: "uint256" },
      { name: "roundId", type: "uint80" },
    ],
    outputs: [
      { name: "settlementValue", type: "int256" },
      { name: "updatedAt", type: "uint256" },
    ],
  },
  {
    type: "function",
    name: "settle",
    stateMutability: "nonpayable",
    inputs: [
      { name: "marketId", type: "uint256" },
      { name: "roundId", type: "uint80" },
    ],
    outputs: [{ name: "settlementValue", type: "int256" }],
  },
  {
    type: "function",
    name: "createAndRegister",
    stateMutability: "nonpayable",
    inputs: [
      { name: "minTick", type: "int256" },
      { name: "maxTick", type: "int256" },
      { name: "tickSpacing", type: "int256" },
      { name: "startTimestamp", type: "uint64" },
      { name: "endTimestamp", type: "uint64" },
      { name: "settlementTimestamp", type: "uint64" },
      { name: "liquidityParameter", type: "uint256" },
      { name: "feePolicy", type: "address" },
      { name: "feed", type: "address" },
      { name: "stockToken", type: "address" },
      { name: "maxStaleness", type: "uint32" },
    ],
    outputs: [{ name: "marketId", type: "uint256" }],
  },
  {
    type: "function",
    name: "owner",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "address" }],
  },
  {
    type: "function",
    name: "bountyBalance",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "event",
    name: "MarketFeedSet",
    inputs: [
      { name: "marketId", type: "uint256", indexed: true },
      { name: "feed", type: "address", indexed: false },
      { name: "stockToken", type: "address", indexed: false },
      { name: "endTimestamp", type: "uint64", indexed: false },
      { name: "maxStaleness", type: "uint32", indexed: false },
    ],
  },
  {
    type: "event",
    name: "MarketCreatedAndRegistered",
    inputs: [
      { name: "marketId", type: "uint256", indexed: true },
      { name: "feed", type: "address", indexed: false },
      { name: "stockToken", type: "address", indexed: false },
      { name: "startTimestamp", type: "uint64", indexed: false },
      { name: "endTimestamp", type: "uint64", indexed: false },
      { name: "settlementTimestamp", type: "uint64", indexed: false },
      { name: "minTick", type: "int256", indexed: false },
      { name: "maxTick", type: "int256", indexed: false },
    ],
  },
] as const;

export const cashSessionLensAbi = [
  {
    type: "function",
    name: "window",
    stateMutability: "pure",
    inputs: [
      { name: "year", type: "uint16" },
      { name: "month", type: "uint8" },
      { name: "mondayDay", type: "uint8" },
    ],
    outputs: [
      { name: "startTimestamp", type: "uint64" },
      { name: "endTimestamp", type: "uint64" },
      { name: "settlementTimestamp", type: "uint64" },
    ],
  },
] as const;

export const aggregatorV3Abi = [
  {
    type: "function",
    name: "latestRoundData",
    stateMutability: "view",
    inputs: [],
    outputs: [
      { name: "roundId", type: "uint80" },
      { name: "answer", type: "int256" },
      { name: "startedAt", type: "uint256" },
      { name: "updatedAt", type: "uint256" },
      { name: "answeredInRound", type: "uint80" },
    ],
  },
  {
    type: "function",
    name: "getRoundData",
    stateMutability: "view",
    inputs: [{ name: "roundId", type: "uint80" }],
    outputs: [
      { name: "roundId", type: "uint80" },
      { name: "answer", type: "int256" },
      { name: "startedAt", type: "uint256" },
      { name: "updatedAt", type: "uint256" },
      { name: "answeredInRound", type: "uint80" },
    ],
  },
  {
    type: "function",
    name: "decimals",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint8" }],
  },
] as const;

/** Testnet MockChainlinkFeed — deployer-writable rounds. */
export const mockChainlinkFeedAbi = [
  ...aggregatorV3Abi,
  {
    type: "function",
    name: "latestRoundId",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint80" }],
  },
  {
    type: "function",
    name: "setRound",
    stateMutability: "nonpayable",
    inputs: [
      { name: "roundId", type: "uint80" },
      { name: "answer", type: "int256" },
      { name: "updatedAt", type: "uint256" },
    ],
    outputs: [],
  },
] as const;
