import { walletFromRequest } from "../../../../lib/server/privy";
import { marketOrThrow, openOnVenue, type PayAsset } from "../../../../lib/server/trade";
import { progressStream } from "../_stream";

export const maxDuration = 300;

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as {
    market?: string; side?: string; marginUsd?: number; leverage?: number; payAsset?: PayAsset; takeProfit?: number; stopLoss?: number;
  };
  return progressStream(async (send) => {
    const w = await walletFromRequest(req);
    const market = marketOrThrow(b.market);
    const leverage = Number(b.leverage);
    if (!(leverage >= 1 && leverage <= 1000)) throw new Error("Pick a leverage between the market's limits.");
    const r = await openOnVenue(
      w,
      {
        market,
        side: b.side === "short" ? "short" : "long",
        marginUsd: Number(b.marginUsd),
        leverage,
        payAsset: b.payAsset === "USDC" ? "USDC" : "HYPE",
        takeProfit: b.takeProfit ? Number(b.takeProfit) : undefined,
        stopLoss: b.stopLoss ? Number(b.stopLoss) : undefined,
      },
      (stage) => send({ stage }),
    );
    return { hash: r.hash };
  });
}
