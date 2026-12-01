import { runSettlementPass } from "../lib/settle";

async function main() {
  const report = await runSettlementPass();
  console.log(JSON.stringify(report, null, 2));
  if (report.results.some((r) => r.status === "error")) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
