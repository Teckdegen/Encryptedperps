import type { PerpMarket, VenueId } from "./hl";

/**
 * Execution venues. Only execution terms come from here (leverage limits, fees, min size,
 * liquidation threshold, whether the venue accepts orders). All market data is Hyperliquid's.
 */
export type Venue = {
  id: VenueId;
  name: string;
  chain: string;
  chainId: number;
  logo: string;
  url: string;
};

export const VENUES: Record<VenueId, Venue> = {
  leverup: { id: "leverup", name: "LeverUp", chain: "Monad", chainId: 143, logo: "/logos/venues/leverup-icon-dark.png", url: "https://leverup.xyz" },
  gtrade: { id: "gtrade", name: "gTrade", chain: "Arbitrum", chainId: 42161, logo: "/logos/venues/gtrade-icon.png", url: "https://gains.trade" },
};

export type VenueTerms = {
  marketId: string;
  venue: VenueId;
  maxLev: number;
  minLev: number;
  /** open fee, percent of position size */
  openFeeP: number;
  /** close fee, percent of position size (LeverUp degen: a minimum close fee applies) */
  closeFeeP: number;
  minPositionUsd: number | null;
  /** loss of margin (percent) that triggers liquidation, as a function of leverage */
  liq: { startP: number; endP: number; startLev: number; endLev: number };
  /** venue currently accepts new orders */
  open: boolean;
};

export async function fetchVenueTerms(signal?: AbortSignal): Promise<VenueTerms[]> {
  const res = await fetch("/api/venues", { signal });
  if (!res.ok) throw new Error("venue terms");
  return res.json();
}

export function liqThresholdP(t: VenueTerms, lev: number) {
  const { startP, endP, startLev, endLev } = t.liq;
  if (lev <= startLev) return startP;
  if (lev >= endLev) return endP;
  return startP + ((lev - startLev) / (endLev - startLev)) * (endP - startP);
}

export const venueOf = (m: PerpMarket) => VENUES[m.venue];
