import type { Metadata } from "next";
import Note from "../note";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "How Encrypted Finance handles wallets, prices, and site storage. Encrypted Finance does not sell personal information.",
};

export default function PrivacyPage() {
  return (
    <Note title="Privacy policy">
      <p>
        Encrypted Finance does not ask you to open an account. A trade is signed in your wallet. USDG and the shares sit in the market
        contracts, not in an account Encrypted Finance controls.
      </p>
      <p>
        The terminal requests a live price for the stock you are viewing. That request uses the symbol you select. Encrypted Finance does
        not sell personal information and does not build an advertising profile.
      </p>
      <p>
        If you use the contact form, the name, email, and message you enter are used only to read what you sent. Encrypted Finance is also
        reachable on X and Telegram.
      </p>
      <p>
        The site may store a cookie preference in your browser so the banner does not repeat every visit. See the{" "}
        <a href="/cookies" className="text-foreground underline decoration-white/25 underline-offset-2 hover:decoration-leaf">
          cookie note
        </a>{" "}
        for that detail.
      </p>
    </Note>
  );
}
