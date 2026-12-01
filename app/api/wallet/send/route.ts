import { errorResponse, walletFromRequest } from "../../../../lib/server/privy";
import { sendOnElysium, type PayAsset } from "../../../../lib/server/trade";

export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const w = await walletFromRequest(req);
    const b = (await req.json()) as { asset?: PayAsset; to?: string; amount?: number };
    const hash = await sendOnElysium(w, b.asset === "USDC" ? "USDC" : "HYPE", String(b.to ?? "") as `0x${string}`, Number(b.amount));
    return Response.json({ hash });
  } catch (e) {
    return errorResponse(e);
  }
}
