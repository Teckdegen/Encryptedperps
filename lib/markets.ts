export type MarketSource = "yahoo";

export type Market = {
  id: string;
  name: string;
  symbol: string;
  source: MarketSource;
  /** Yahoo ticker */
  feed: string;
  /** TradingView-style label for UI */
  chartLabel: string;
  /** Official brand mark asset */
  mark: string;
  /** wordmark = full name mark (NVIDIA); logo = symbol/icon */
  markKind: "wordmark" | "logo";
  /** Black marks need invert on the dark terminal */
  markInvert?: boolean;
};

export const MARKETS: Market[] = [
  {
    id: "NVDA",
    name: "Nvidia",
    symbol: "NVDA",
    source: "yahoo",
    feed: "NVDA",
    chartLabel: "NASDAQ:NVDA",
    mark: "/logos/nvidia-icon.svg",
    markKind: "logo",
  },
  {
    id: "AAPL",
    name: "Apple",
    symbol: "AAPL",
    source: "yahoo",
    feed: "AAPL",
    chartLabel: "NASDAQ:AAPL",
    mark: "/logos/apple.svg",
    markKind: "logo",
    markInvert: true,
  },
  {
    id: "TSLA",
    name: "Tesla",
    symbol: "TSLA",
    source: "yahoo",
    feed: "TSLA",
    chartLabel: "NASDAQ:TSLA",
    mark: "/logos/tesla.svg",
    markKind: "logo",
  },
  {
    id: "MSFT",
    name: "Microsoft",
    symbol: "MSFT",
    source: "yahoo",
    feed: "MSFT",
    chartLabel: "NASDAQ:MSFT",
    mark: "/logos/microsoft.svg",
    markKind: "logo",
  },
  {
    id: "AMZN",
    name: "Amazon",
    symbol: "AMZN",
    source: "yahoo",
    feed: "AMZN",
    chartLabel: "NASDAQ:AMZN",
    mark: "/logos/amazon-icon.svg",
    markKind: "logo",
  },
];

export function getMarket(id: string) {
  return MARKETS.find((market) => market.id === id.toUpperCase()) ?? MARKETS[0];
}

export function findMarket(id: string) {
  return MARKETS.find((market) => market.id === id.toUpperCase()) ?? null;
}

export const DEFAULT_MARKET_ID = MARKETS[0].id;
