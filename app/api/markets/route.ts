import { connection } from "next/server";
import { getAllMarketSnapshots } from "../../../lib/market-feed";

/** One round-trip for the markets table / picker (Yahoo spark batch or Finnhub). */
export async function GET() {
  await connection();
  try {
    const markets = await getAllMarketSnapshots();
    return Response.json({ markets });
  } catch {
    return Response.json({ error: "Market feed failed" }, { status: 502 });
  }
}
