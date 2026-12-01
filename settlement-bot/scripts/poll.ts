/**
 * Long-running settlement poller for Railway / any always-on host.
 *
 * - Polls markets every SETTLE_POLL_MS (default 5 minutes)
 * - Settles + rolls next market when due
 * - RPC failover via SETTLE_RPC_URLS (viem fallback)
 * - Subgraph backup if multicall throws
 * - Exponential backoff on repeated failures
 * - Optional HTTP health on PORT (Railway healthcheck)
 */
import http from "node:http";
import {
  chainId,
  dryRun,
  networkName,
  pollErrorBackoffMs,
  pollIntervalMs,
  rpcUrls,
} from "../lib/config";
import {
  createSettlerPublicClient,
  createSettlerWalletClient,
  probeRpcs,
  walletAddress,
} from "../lib/clients";
import { runSettlementPass, type SettleRunReport } from "../lib/settle";

type Health = {
  ok: boolean;
  network: string;
  chainId: number;
  keeper: string | null;
  dryRun: boolean;
  pollIntervalMs: number;
  startedAt: string;
  lastPassAt: string | null;
  lastError: string | null;
  consecutiveErrors: number;
  lastReport: SettleRunReport | null;
  rpcProbes: Awaited<ReturnType<typeof probeRpcs>>;
};

const health: Health = {
  ok: true,
  network: networkName(),
  chainId: chainId(),
  keeper: walletAddress(),
  dryRun: dryRun() || !walletAddress(),
  pollIntervalMs: pollIntervalMs(),
  startedAt: new Date().toISOString(),
  lastPassAt: null,
  lastError: null,
  consecutiveErrors: 0,
  lastReport: null,
  rpcProbes: [],
};

let stopping = false;
let wake: (() => void) | null = null;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    wake = () => {
      clearTimeout(timer);
      resolve();
    };
  });
}

function log(line: string, extra?: unknown) {
  const stamp = new Date().toISOString();
  if (extra !== undefined) {
    console.log(`[${stamp}] ${line}`, typeof extra === "string" ? extra : JSON.stringify(extra));
  } else {
    console.log(`[${stamp}] ${line}`);
  }
}

async function ensureRpcHealthy(): Promise<boolean> {
  const probes = await probeRpcs();
  health.rpcProbes = probes;
  const ok = probes.some((p) => p.ok);
  if (!ok) {
    const detail = probes.map((p) => `${p.url}: ${p.error ?? "fail"}`).join(" | ");
    throw new Error(`All RPCs failed — ${detail || "no URLs configured"}`);
  }
  return true;
}

async function runPass(): Promise<void> {
  await ensureRpcHealthy();

  // Fresh clients each pass so fallback transport can recover after outages.
  const client = createSettlerPublicClient();
  const wallet = createSettlerWalletClient();
  const report = await runSettlementPass({ client, wallet });

  health.lastPassAt = report.at;
  health.lastReport = report;
  health.lastError = report.discoveryWarning ?? null;
  health.consecutiveErrors = 0;
  health.ok = true;

  const settled = report.results.filter((r) => r.status === "settled");
  const errored = report.results.filter((r) => r.status === "error");

  if (settled.length || errored.length || report.due > 0) {
    log("pass", {
      network: report.network,
      source: report.discoverySource,
      tracked: report.tracked,
      due: report.due,
      settled: settled.map((r) => r.symbol ?? r.marketId),
      errors: errored.map((r) => ({ id: r.marketId, reason: r.reason })),
      next: settled
        .map((r) => r.nextMarket)
        .filter(Boolean)
        .map((n) => n?.marketId),
    });
  } else {
    log(
      `idle tracked=${report.tracked} due=0 source=${report.discoverySource}` +
        (report.discoveryWarning ? ` warn=${report.discoveryWarning}` : ""),
    );
  }

  if (errored.length) {
    health.consecutiveErrors = errored.length;
    health.lastError = errored.map((r) => r.reason).join("; ");
  }
}

function nextDelayMs(): number {
  if (health.consecutiveErrors <= 0) return pollIntervalMs();
  const base = pollErrorBackoffMs();
  const capped = Math.min(base * 2 ** Math.min(health.consecutiveErrors - 1, 5), 15 * 60_000);
  return capped;
}

function startHealthServer() {
  const port = Number(process.env.PORT || process.env.SETTLE_HEALTH_PORT || "0");
  if (!Number.isFinite(port) || port <= 0) {
    log("health server disabled (set PORT or SETTLE_HEALTH_PORT to enable)");
    return;
  }

  const server = http.createServer((req, res) => {
    if (req.url === "/health" || req.url === "/") {
      const body = JSON.stringify(health, null, 2);
      res.writeHead(health.ok || health.consecutiveErrors < 5 ? 200 : 503, {
        "content-type": "application/json",
      });
      res.end(body);
      return;
    }
    res.writeHead(404).end("not found");
  });

  server.listen(port, () => log(`health listening on :${port} (/health)`));
}

async function main() {
  log("settlement poller starting", {
    network: networkName(),
    chainId: chainId(),
    keeper: walletAddress(),
    dryRun: health.dryRun,
    pollIntervalMs: pollIntervalMs(),
    errorBackoffMs: pollErrorBackoffMs(),
    rpcs: rpcUrls(),
  });

  if (!walletAddress() && !dryRun()) {
    log("WARNING: no SETTLE_PRIVATE_KEY — passes will be dry-run only");
  }

  startHealthServer();

  process.on("SIGTERM", () => {
    stopping = true;
    log("SIGTERM — stopping after current wait");
    wake?.();
  });
  process.on("SIGINT", () => {
    stopping = true;
    log("SIGINT — stopping after current wait");
    wake?.();
  });

  while (!stopping) {
    try {
      await runPass();
    } catch (err) {
      health.ok = false;
      health.consecutiveErrors += 1;
      health.lastError = err instanceof Error ? err.message : String(err);
      health.lastPassAt = new Date().toISOString();
      log(`pass failed (#${health.consecutiveErrors})`, health.lastError);
    }

    if (stopping) break;
    const delay = nextDelayMs();
    log(`sleep ${Math.round(delay / 1000)}s`);
    await sleep(delay);
  }

  log("poller stopped");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
