import type { Metadata } from "next";
import Note from "../note";

export const metadata: Metadata = {
  title: "API Docs",
  description: "Encrypted Finance quote API: GET /api/quote for NVDA, AAPL, TSLA, MSFT, or AMZN. Orders are wallet transactions.",
};

export default function ApiDocsPage() {
  return (
    <Note title="API Docs">
      <p>
        The live price used by the terminal is available at GET /api/quote?symbol=. The symbol must be NVDA, AAPL, TSLA, MSFT, or
        AMZN.
      </p>
      <p>
        A successful response is JSON with symbol, price, and previous. An unknown symbol returns 400. If the price source fails,
        the response is 502.
      </p>
      <p>
        Opening or selling a prediction is a transaction you sign in your wallet, the same action as Open Prediction in the
        terminal. There is no separate order endpoint.
      </p>
    </Note>
  );
}
