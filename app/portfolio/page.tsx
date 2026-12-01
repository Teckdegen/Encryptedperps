import type { Metadata } from "next";
import { cookies } from "next/headers";
import Providers from "../providers";
import AppChrome from "../trade/app-chrome";
import PortfolioPanel from "./portfolio-panel";

export const metadata: Metadata = {
  title: "Portfolio",
  description: "Your Encrypted Finance positions, USDG, and tokenized stock balances on Robinhood Chain.",
};

export default async function PortfolioPage() {
  const jar = await cookies();
  return (
    <Providers cookies={jar.toString()}>
      <AppChrome className="min-h-dvh trade-scroll" hideTicker>
        <main className="trade-sheet-scroll mx-auto w-full max-w-3xl flex-1 overflow-auto px-4 pt-10 pb-8 sm:px-5 sm:pt-12">
          <PortfolioPanel />
        </main>
      </AppChrome>
    </Providers>
  );
}
