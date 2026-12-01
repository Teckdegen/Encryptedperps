import { connection } from "next/server";
import type { NextRequest } from "next/server";
import { getMarket } from "../../../lib/markets";
import { BAND_HALF_WIDTH, getMarketSnapshot, type MarketSnapshot } from "../../../lib/market-feed";

export { BAND_HALF_WIDTH, type MarketSnapshot };

export async function GET(request: NextRequest) {
  await connection();
  const id = (request.nextUrl.searchParams.get("symbol") ?? "NVDA").toUpperCase();
  const market = getMarket(id);

  try {
    const snapshot = await getMarketSnapshot(market);
    return Response.json(snapshot);
  } catch {
    return Response.json({ error: "Market feed failed" }, { status: 502 });
  }
}
