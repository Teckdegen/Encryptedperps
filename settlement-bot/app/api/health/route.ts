import { NextResponse } from "next/server";
import {
  chainId,
  configuredMarketIds,
  coreAddress,
  dryRun,
  isMainnet,
  networkName,
  rpcUrls,
  settlerAddress,
  subgraphBackupUrl,
} from "../../../lib/config";
import { createSettlerPublicClient, probeRpcs, walletAddress } from "../../../lib/clients";
import { loadTrackedMarkets, dueMarkets } from "../../../lib/markets";

export async function GET() {
  const probes = await probeRpcs();
  let discovery: unknown = null;
  try {
    const client = createSettlerPublicClient();
    const { markets, source, error } = await loadTrackedMarkets(client);
    discovery = {
      source,
      warning: error,
      tracked: markets.length,
      due: dueMarkets(markets).length,
      markets: markets.map((m) => ({
        marketId: m.marketId.toString(),
        symbol: m.symbol,
        settled: m.settled,
        endTimestamp: m.endTimestamp.toString(),
        feed: m.feed,
      })),
    };
  } catch (err) {
    discovery = { error: err instanceof Error ? err.message : String(err) };
  }

  return NextResponse.json({
    ok: probes.some((p) => p.ok),
    network: networkName(),
    mainnet: isMainnet(),
    chainId: chainId(),
    core: coreAddress(),
    settler: settlerAddress(),
    keeper: walletAddress(),
    dryRun: dryRun() || !walletAddress(),
    rpcUrls: rpcUrls(),
    rpcProbes: probes,
    configuredMarketIds: configuredMarketIds().map(String),
    subgraphBackup: subgraphBackupUrl(),
    discovery,
  });
}
