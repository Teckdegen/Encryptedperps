import { connection } from "next/server";
import type { NextRequest } from "next/server";
import { getMarket } from "../../../lib/markets";
import { getMarketSnapshot } from "../../../lib/market-feed";

const ALLOWED = new Set(["NVDA", "AAPL", "TSLA", "MSFT", "AMZN"]);

export async function GET(request: NextRequest) {
  await connection();
  const symbol = (request.nextUrl.searchParams.get("symbol") ?? "NVDA").toUpperCase();
  if (!ALLOWED.has(symbol)) {
    return Response.json({ error: "Unknown symbol" }, { status: 400 });
  }

  try {
    const snapshot = await getMarketSnapshot(getMarket(symbol));
    return Response.json({
      symbol: snapshot.symbol,
      price: snapshot.mark,
      previous: snapshot.previous,
      marketState: snapshot.marketState,
      source: snapshot.source,
    });
  } catch {
    return Response.json({ error: "Price feed failed" }, { status: 502 });
  }
}
