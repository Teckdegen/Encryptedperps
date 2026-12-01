import { errorResponse } from "../../../lib/server/privy";

/** NDJSON progress stream: one {stage} line per step, then {stage:"done", ...} or {stage:"error", error}. */
export function progressStream(run: (send: (line: Record<string, unknown>) => void) => Promise<Record<string, unknown>>) {
  const enc = new TextEncoder();
  const body = new ReadableStream({
    async start(controller) {
      const send = (line: Record<string, unknown>) => controller.enqueue(enc.encode(`${JSON.stringify(line)}\n`));
      try {
        const result = await run(send);
        send({ stage: "done", ...result });
      } catch (e) {
        const res = errorResponse(e);
        send({ stage: "error", ...(await res.json()) });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(body, { headers: { "content-type": "application/x-ndjson", "cache-control": "no-store" } });
}
