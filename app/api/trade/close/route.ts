import { walletFromRequest } from "../../../../lib/server/privy";
import { closeOnVenue, marketOrThrow, type PayAsset } from "../../../../lib/server/trade";
import { progressStream } from "../_stream";

export const maxDuration = 300;

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { market?: string; id?: string | number; receive?: PayAsset };
  return progressStream(async (send) => {
    const w = await walletFromRequest(req);
    if (b.id == null) throw new Error("Missing position.");
    await closeOnVenue(w, { market: marketOrThrow(b.market), id: b.id, receive: b.receive === "USDC" ? "USDC" : "HYPE" }, (stage) => send({ stage }));
    return {};
  });
}
