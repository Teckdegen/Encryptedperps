import type { Metadata } from "next";
import { cookies } from "next/headers";
import Providers from "../providers";
import AppChrome from "../trade/app-chrome";
import StakePanel from "./stake-panel";

export const metadata: Metadata = {
  title: "Stake",
  description: "Stake MON to earn a share of Encrypted Finance trading fees in USDG.",
};

export default async function EarnStakePage() {
  const jar = await cookies();
  return (
    <Providers cookies={jar.toString()}>
      <AppChrome className="min-h-dvh trade-scroll" hideTicker>
        <main className="trade-sheet-scroll mx-auto w-full max-w-3xl flex-1 overflow-auto px-4 pt-10 pb-8 sm:px-5 sm:pt-12">
          <StakePanel />
        </main>
      </AppChrome>
    </Providers>
  );
}
