import type { Metadata } from "next";
import Note from "../note";

export const metadata: Metadata = {
  title: "Terms and conditions",
  description:
    "Terms for using Encrypted Finance: wallet trading, USDG shares, Friday close via Chainlink, and no brokerage or custody.",
};

export default function TermsPage() {
  return (
    <Note title="Terms and conditions">
      <p>
        Encrypted Finance is a market for a stock’s Friday closing price. You trade with your own wallet and your own USDG until Friday
        4:00 ET each week.
      </p>
      <p>
        A winning share pays $1 of the USDG already in the market. You receive USDG, not the stock. You can lose what you spend.
        Nothing on this site is financial advice.
      </p>
      <p>
        Encrypted Finance is not a broker, does not custody assets, and does not set Friday’s close. The close is the Chainlink round at
        4:00 ET, rounded down to a whole dollar.
      </p>
      <p>
        By using the site or the markets, you agree to trade only with funds and wallets you control, and to read the market
        contracts before you sign. If you cannot agree, do not use Encrypted Finance.
      </p>
    </Note>
  );
}
