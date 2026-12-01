import "server-only";
import { PrivyClient } from "@privy-io/node";
import { createViemAccount } from "@privy-io/node/viem";
import { createWalletClient, http, type WalletClient } from "viem";
import { CHAINS, type ChainKey } from "../exec/chains";

/**
 * Server-side signing for users' own Privy embedded wallets.
 * The user adds our key quorum as a signer once (client: useSigners().addSigners); after that the
 * backend signs with PRIVY_AUTHORIZATION_PRIVATE_KEY and broadcasts through our own RPCs.
 */
const APP_ID = process.env.NEXT_PUBLIC_PRIVY_APP_ID ?? "";
const APP_SECRET = process.env.PRIVY_APP_SECRET ?? "";
const AUTH_KEY = process.env.PRIVY_AUTHORIZATION_PRIVATE_KEY ?? "";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

let client: PrivyClient | null = null;
function privy() {
  if (!APP_ID || !APP_SECRET) throw new HttpError(500, "Server is missing PRIVY_APP_SECRET.");
  return (client ??= new PrivyClient({ appId: APP_ID, appSecret: APP_SECRET }));
}

export type UserWallet = { userId: string; walletId: string; address: `0x${string}` };

/** Verifies the bearer token and returns the caller's embedded Ethereum wallet (from Privy, never from the client). */
export async function walletFromRequest(req: Request): Promise<UserWallet> {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) throw new HttpError(401, "Log in again.");
  let userId: string;
  try {
    userId = (await privy().utils().auth().verifyAccessToken(token)).user_id;
  } catch {
    throw new HttpError(401, "Your session expired. Log in again.");
  }
  const res = await fetch(`https://api.privy.io/v1/users/${encodeURIComponent(userId)}`, {
    headers: { authorization: `Basic ${Buffer.from(`${APP_ID}:${APP_SECRET}`).toString("base64")}`, "privy-app-id": APP_ID },
    cache: "no-store",
  });
  if (!res.ok) throw new HttpError(502, "Could not load your account.");
  const user = (await res.json()) as {
    linked_accounts?: { type: string; address?: string; id?: string; chain_type?: string; wallet_client_type?: string }[];
  };
  const w = user.linked_accounts?.find((a) => a.type === "wallet" && a.chain_type === "ethereum" && a.wallet_client_type === "privy" && a.id && a.address);
  if (!w) throw new HttpError(400, "Your wallet is still being set up. Try again in a moment.");
  return { userId, walletId: w.id!, address: w.address as `0x${string}` };
}

/** viem wallet client that signs with the user's Privy wallet via our authorization key. */
export function serverWalletClient(w: UserWallet, chain: ChainKey): WalletClient {
  if (!AUTH_KEY) throw new HttpError(500, "Server is missing PRIVY_AUTHORIZATION_PRIVATE_KEY.");
  const account = createViemAccount(privy(), {
    walletId: w.walletId,
    address: w.address,
    authorizationContext: { authorization_private_keys: [AUTH_KEY] },
  });
  return createWalletClient({ account, chain: CHAINS[chain].chain, transport: http(CHAINS[chain].rpc) });
}

export function errorResponse(e: unknown) {
  const status = e instanceof HttpError ? e.status : 500;
  const raw = (e as { shortMessage?: string; message?: string })?.shortMessage ?? (e as Error)?.message ?? "Something went wrong.";
  const message = /not authorized|authorization|signer|key quorum/i.test(raw)
    ? "Trading access is not enabled for this wallet yet. Refresh and approve trading access."
    : raw.split("\n")[0];
  return Response.json({ error: message }, { status });
}
