import type { Metadata } from "next";
import Note from "../note";

export const metadata: Metadata = {
  title: "GitHub",
  description: "Encrypted Finance market rules live in the contracts. The public repository is where that code is published.",
};

export default function GithubPage() {
  return (
    <Note title="GitHub">
      <p>
        The market rules are the contracts. Ownership, upgrades, the pause, and settlement are that code, and anyone can read it
        before they trade.
      </p>
      <p>The public repository is where those contracts and this site are published.</p>
    </Note>
  );
}
