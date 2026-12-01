import { errorResponse, walletFromRequest } from "../../../../lib/server/privy";
import { marketOrThrow, quoteOpen, type PayAsset } from "../../../../lib/server/trade";

/** What the user pays from their Elysium balance for a given margin. */
export async function POST(req: Request) {
  try {
    const w = await walletFromRequest(req);
    const b = (await req.json()) as { market?: string; marginUsd?: number; payAsset?: PayAsset };
    const q = await quoteOpen(w, marketOrThrow(b.market), Number(b.marginUsd), b.payAsset === "USDC" ? "USDC" : "HYPE");
    return Response.json({ payAmount: q.payAmount, payAsset: q.payAsset, payUsd: q.payUsd, collateralUsd: q.collateralUsd, feeUsd: q.feeUsd });
  } catch (e) {
    return errorResponse(e);
  }
}
