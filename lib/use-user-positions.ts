"use client";

import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { usePublicClient } from "wagmi";
import { ACTIVE_CHAIN_ID } from "./chains";
import { CLMSR_CORE_ADDRESS, CLMSR_POSITION_ADDRESS } from "./contracts";
import { fetchUserPositions, type UserPosition } from "./user-positions";

export type { UserPosition };

export const USER_POSITIONS_QUERY_KEY = "clmsr-user-positions";

/** Invalidate every positions query (all markets + per-market) after a trade. */
export function invalidateUserPositions(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ queryKey: [USER_POSITIONS_QUERY_KEY] });
}

export function useUserPositions(
  owner: string | undefined,
  opts?: { marketId?: bigint | null; refetchInterval?: number },
) {
  // Pin to the active Mondaze chain so the client exists even on a mismatched wallet chain.
  const client = usePublicClient({ chainId: ACTIVE_CHAIN_ID });
  const marketId = opts?.marketId ?? null;
  const interval = opts?.refetchInterval ?? 30_000;

  return useQuery({
    queryKey: [
      USER_POSITIONS_QUERY_KEY,
      CLMSR_CORE_ADDRESS,
      CLMSR_POSITION_ADDRESS,
      owner?.toLowerCase() ?? null,
      marketId?.toString() ?? "all",
    ],
    enabled: Boolean(client && CLMSR_POSITION_ADDRESS && owner),
    refetchInterval: interval,
    staleTime: 0,
    queryFn: async (): Promise<UserPosition[]> => {
      if (!client || !owner) return [];
      return fetchUserPositions(client, owner as `0x${string}`, { marketId });
    },
  });
}

export function useInvalidateUserPositions() {
  const queryClient = useQueryClient();
  return () => invalidateUserPositions(queryClient);
}
