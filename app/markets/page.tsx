import type { Metadata } from "next";
import { cookies } from "next/headers";
import Providers from "../providers";
import AppChrome from "../trade/app-chrome";
import MarketsPanel from "./markets-panel";

export const metadata: Metadata = {
  title: "Markets",
  description: "Friday closing price markets on Encrypted Finance. Trade whole-dollar ranges in USDG on Robinhood Chain Testnet.",
};

export default async function MarketsPage() {
  const jar = await cookies();
  return (
    <Providers cookies={jar.toString()}>
      <AppChrome className="trade-scroll">
        <main className="trade-sheet-scroll mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col px-1.5 py-3 sm:px-5 sm:py-6">
          <MarketsPanel />
        </main>
      </AppChrome>
    </Providers>
  );
}
