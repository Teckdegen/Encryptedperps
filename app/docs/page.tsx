import type { Metadata } from "next";
import Note from "../note";

export const metadata: Metadata = {
  title: "Docs",
  description:
    "How Encrypted Finance markets work: weekly Friday close, whole-dollar shares, $1 USDG payout, and Chainlink settlement.",
};

export default function DocsPage() {
  return (
    <Note title="Docs">
      <p>
        Encrypted Finance is a market for a stock’s Friday closing price. Each week’s market stays open until Friday 4:00 ET on Robinhood
        Chain. Collateral is USDG.
      </p>
      <p>
        You choose whole-dollar ranges and buy shares of those dollars. If Friday’s close lands on a dollar you hold, each share
        of that dollar pays $1 of the USDG already in the market. You receive USDG, not the stock. A share of any other dollar
        pays nothing.
      </p>
      <p>
        Each stock has its own Chainlink feed. The close is that feed’s last round at 4:00 ET, rounded down to a whole dollar.
        Encrypted Finance does not pick the number.
      </p>
      <p>
        You connect a wallet such as MetaMask or Rabby and sign with your own key. USDG and the shares sit in the market
        contracts. You can sell the shares any time before Friday 4:00 ET.
      </p>
      <div id="bounty" className="scroll-mt-8">
        <p>
          Settlement bounty docs are coming soon. Keepers who settle a Friday close can earn a flat USDG payout when the
          bounty pot is funded.
        </p>
      </div>
    </Note>
  );
}
