import styles from "./page.module.css";

export default function Home() {
  return (
    <main className={styles.main}>
      <h1 className={styles.title}>Mondaze settlement bot</h1>
      <p className={styles.lead}>
        Polls CLMSR markets over RPC/multicall (no subgraph required) and calls{" "}
        <code>ChainlinkSettler.settle</code> when the Friday session is due.
      </p>
      <ul className={styles.list}>
        <li>
          <a href="/api/health">GET /api/health</a> — RPC probes + market discovery
        </li>
        <li>
          <a href="/api/cron/settle">GET /api/cron/settle</a> — run a settlement pass (auth
          required)
        </li>
      </ul>
      <p className={styles.note}>
        Configure <code>SETTLE_PRIVATE_KEY</code>, RPC URLs, and <code>CRON_SECRET</code> in{" "}
        <code>.env</code>, then run <code>npm start</code>. See README.
      </p>
    </main>
  );
}
