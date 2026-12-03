import type { NextRequest } from "next/server";

/**
 * Server-side pass-through for LeverUp's oracle service. Its CORS only allows leverup.xyz (and
 * localhost), so the browser on our domain gets "Failed to fetch". Only the two price endpoints
 * an order needs are forwarded, with a size cap; nothing user-specific is added.
 */
const API = "https://service.leverup.xyz";
const ENDPOINTS: Record<string, string> = {
  "updates-by-position": "/v1/oracle/price/updates/by-position",
  "pairs-latest": "/v1/oracle/price/pairs/latest",
};

/** GET /api/leverup/history?owner=0x… → the owner's LeverUp trade history (public data). */
export async function GET(request: NextRequest, ctx: { params: Promise<{ endpoint: string }> }) {
  if ((await ctx.params).endpoint !== "history") return Response.json({ error: "Unknown endpoint" }, { status: 404 });
  const owner = request.nextUrl.searchParams.get("owner") ?? "";
  if (!/^0x[0-9a-fA-F]{40}$/.test(owner)) return Response.json({ error: "Bad address" }, { status: 400 });
  try {
    const res = await fetch(`${API}/v1/user/${owner}/trade/history?block_chain=MONAD&size=100`, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
    return new Response(await res.text(), { status: res.status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  } catch {
    return Response.json({ error: "LeverUp did not answer" }, { status: 502 });
  }
}

export async function POST(request: NextRequest, ctx: { params: Promise<{ endpoint: string }> }) {
  const path = ENDPOINTS[(await ctx.params).endpoint];
  if (!path) return Response.json({ error: "Unknown endpoint" }, { status: 404 });
  const body = await request.text();
  if (body.length > 4096) return Response.json({ error: "Too large" }, { status: 413 });
  try {
    const res = await fetch(`${API}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body, cache: "no-store", signal: AbortSignal.timeout(10_000) });
    return new Response(await res.text(), { status: res.status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  } catch {
    return Response.json({ error: "LeverUp did not answer" }, { status: 502 });
  }
}
