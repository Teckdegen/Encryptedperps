import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PERP_MARKETS, findPerp } from "../../../lib/hl";
import Providers from "../../providers";
import TradeApp from "../trade-app";

type Props = {
  params: Promise<{ symbol: string }>;
};

export function generateStaticParams() {
  return PERP_MARKETS.map((market) => ({ symbol: market.id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { symbol } = await params;
  const market = findPerp(symbol);
  if (!market) {
    return { title: "Trade" };
  }
  const title = `${market.label} at 1000x`;
  const description = `Go long or short ${market.label} with up to 1000x leverage on Encrypted Finance.`;
  return {
    title,
    description,
    openGraph: { title, description },
    twitter: { title, description },
  };
}

function TradeFallback() {
  return <div className="min-h-dvh bg-[#161616]" aria-hidden />;
}

async function TradeSymbolContent({ params }: Props) {
  const { symbol } = await params;
  const market = findPerp(symbol);
  if (!market) notFound();

  // cookies() is dynamic under cacheComponents — must stay inside Suspense
  // or the route blocks on the blank app/loading.tsx shell.
  const jar = await cookies();
  return (
    <Providers cookies={jar.toString()}>
      <TradeApp symbol={market.id} />
    </Providers>
  );
}

export default function TradeSymbolPage({ params }: Props) {
  return (
    <Suspense fallback={<TradeFallback />}>
      <TradeSymbolContent params={params} />
    </Suspense>
  );
}
