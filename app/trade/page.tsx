import { redirect } from "next/navigation";
import { DEFAULT_PERP_ID } from "../../lib/hl";

export default function TradeIndexPage() {
  redirect(`/trade/${DEFAULT_PERP_ID}`);
}
