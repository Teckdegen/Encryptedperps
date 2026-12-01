import { NextResponse } from "next/server";
import { cronSecret } from "../../../../lib/config";
import { runSettlementPass } from "../../../../lib/settle";

export const maxDuration = 60;

function authorized(req: Request): boolean {
  const secret = cronSecret();
  if (!secret) return process.env.NODE_ENV === "development";
  const header = req.headers.get("authorization");
  if (header === `Bearer ${secret}`) return true;
  const url = new URL(req.url);
  return url.searchParams.get("secret") === secret;
}

async function handle(req: Request) {
  if (!authorized(req)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const report = await runSettlementPass();
    const failed = report.results.some((r) => r.status === "error");
    return NextResponse.json(report, { status: failed ? 207 : 200 });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : String(err),
      },
      { status: 500 },
    );
  }
}

export async function GET(req: Request) {
  return handle(req);
}

export async function POST(req: Request) {
  return handle(req);
}
