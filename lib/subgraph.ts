/** Goldsky Mondaze subgraph (Robinhood Chain mainnet) — must match current deployment. */
export const GOLDSKY_SUBGRAPH_URL =
  process.env.NEXT_PUBLIC_GOLDSKY_SUBGRAPH_URL?.trim() ||
  "https://api.goldsky.com/api/public/project_cmuk1ymm26sj4010g8key0hia/subgraphs/mondaze-robinhood-mainnet/1.0.0/gn";

export const GOLDSKY_SUBGRAPH_NAME = "mondaze-robinhood-mainnet/1.0.0";

/** Reject known stale subgraph URLs that index a previous deployment. */
export function assertLiveSubgraphUrl(url: string) {
  if (url.includes("robinhood-testnet")) {
    console.warn(
      "[mondaze] NEXT_PUBLIC_GOLDSKY_SUBGRAPH_URL points at a testnet subgraph — use …/mondaze-robinhood-mainnet/1.0.0/gn",
    );
  }
}

assertLiveSubgraphUrl(GOLDSKY_SUBGRAPH_URL);

export async function subgraphQuery<T>(
  query: string,
  variables?: Record<string, unknown>,
): Promise<T> {
  const res = await fetch(GOLDSKY_SUBGRAPH_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query, variables }),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Subgraph HTTP ${res.status}`);
  }
  const payload = (await res.json()) as { data?: T; errors?: { message: string }[] };
  if (payload.errors?.length) {
    throw new Error(payload.errors.map((e) => e.message).join("; "));
  }
  if (!payload.data) throw new Error("Subgraph returned no data");
  return payload.data;
}
