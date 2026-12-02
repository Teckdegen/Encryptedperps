import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ENCRYPT_TOKEN_ADDRESS, ENCRYPT_TOKEN_URL } from "../site";

export const metadata: Metadata = {
  title: "Whitepaper",
  description:
    "Encrypted Finance: a private ZK order book on Elysium. How the live product works today, what is private and what is not, and the design of the order book.",
};

const PDF = "/encrypted-finance-whitepaper.pdf";
const SERIF = { fontFamily: '"Times New Roman", Times, "Nimbus Roman", serif' } as const;

/* ---------- small typesetting helpers ---------- */

function Section({ n, title, children }: { n: string; title: string; children: ReactNode }) {
  return (
    <section className="mt-7 break-inside-auto">
      <h2 className="mb-2 text-[1.08em] font-bold break-after-avoid">
        {n}. {title}
      </h2>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function Sub({ n, title, children }: { n: string; title: string; children: ReactNode }) {
  return (
    <div className="space-y-3">
      <h3 className="mt-4 font-bold italic break-after-avoid">
        {n} {title}
      </h3>
      {children}
    </div>
  );
}

function Figure({ n, caption, children }: { n: number; caption: string; children: ReactNode }) {
  return (
    <figure className="my-5 break-inside-avoid">
      <div className="flex justify-center">{children}</div>
      <figcaption className="mt-2 text-center text-[0.9em]">
        <span className="font-bold">Figure {n}.</span> {caption}
      </figcaption>
    </figure>
  );
}

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <table className="my-4 w-full break-inside-avoid border-collapse text-[0.92em]">
      <thead>
        <tr className="border-y border-black">
          {head.map((h) => (
            <th key={h} className="px-2 py-1.5 text-left font-bold">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r[0]} className="border-b border-black/30 align-top">
            {r.map((c, i) => (
              <td key={i} className="px-2 py-1.5">
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const Eq = ({ children }: { children: ReactNode }) => <p className="my-3 !text-center italic">{children}</p>;

/* ---------- figures ---------- */

function Box({ x, y, w, label, sub }: { x: number; y: number; w: number; label: string; sub?: string }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={44} fill="none" stroke="black" strokeWidth={1} />
      <text x={x + w / 2} y={sub ? y + 19 : y + 27} textAnchor="middle" fontSize={13}>
        {label}
      </text>
      {sub ? (
        <text x={x + w / 2} y={y + 35} textAnchor="middle" fontSize={10.5} fontStyle="italic">
          {sub}
        </text>
      ) : null}
    </g>
  );
}

function Line({ x1, y1, x2, y2 }: { x1: number; y1: number; x2: number; y2: number }) {
  return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="black" strokeWidth={1} markerEnd="url(#arr)" />;
}

const Defs = () => (
  <defs>
    <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
      <path d="M0,0 L10,5 L0,10 z" fill="black" />
    </marker>
  </defs>
);

function ExecutionFigure() {
  return (
    <svg viewBox="0 0 560 230" className="w-full max-w-[560px]" style={SERIF} role="img" aria-label="Execution flow today">
      <Defs />
      <Box x={10} y={10} w={140} label="Source wallet" sub="any chain" />
      <Box x={210} y={10} w={140} label="HYDE" sub="private funding" />
      <Box x={410} y={10} w={140} label="Trading wallet" sub="HYPE on Elysium" />
      <Line x1={150} y1={32} x2={208} y2={32} />
      <Line x1={350} y1={32} x2={408} y2={32} />
      <Box x={410} y={95} w={140} label="Relay" sub="HYPE to USDC" />
      <Line x1={480} y1={54} x2={480} y2={93} />
      <Box x={230} y={175} w={150} label="LeverUp" sub="Monad · BTC, ETH" />
      <Box x={400} y={175} w={150} label="gTrade" sub="Arbitrum · EUR, GBP, JPY" />
      <Line x1={455} y1={139} x2={330} y2={173} />
      <Line x1={480} y1={139} x2={475} y2={173} />
      <Box x={10} y={175} w={160} label="Hyperliquid" sub="prices and charts" />
    </svg>
  );
}

function BatchFigure() {
  return (
    <svg viewBox="0 0 560 250" className="w-full max-w-[560px]" style={SERIF} role="img" aria-label="ZK order book batch">
      <Defs />
      <Box x={10} y={10} w={120} label="Sealed order" sub="trader A" />
      <Box x={10} y={64} w={120} label="Sealed order" sub="trader B" />
      <Box x={10} y={118} w={120} label="Sealed order" sub="trader C" />
      <Box x={200} y={64} w={150} label="Batch matcher" sub="one clearing price" />
      <Line x1={130} y1={32} x2={198} y2={78} />
      <Line x1={130} y1={86} x2={198} y2={86} />
      <Line x1={130} y1={140} x2={198} y2={94} />
      <Box x={410} y={64} w={140} label="Validity proof" sub="π" />
      <Line x1={350} y1={86} x2={408} y2={86} />
      <Box x={200} y={190} w={350} label="Elysium contract" sub="verify π · add new commitments · spend nullifiers" />
      <Line x1={480} y1={108} x2={480} y2={188} />
      <text x={70} y={215} textAnchor="middle" fontSize={11} fontStyle="italic">
        public: root, nullifiers,
      </text>
      <text x={70} y={230} textAnchor="middle" fontSize={11} fontStyle="italic">
        price, total volume
      </text>
    </svg>
  );
}

/* ---------- page ---------- */

export default function WhitepaperPage() {
  return (
    <main className="min-h-dvh bg-[#1b1a19] px-3 py-6 sm:px-6 sm:py-10 print:bg-white print:p-0">
      <style>{`@page { size: Letter; margin: 0.9in 0.95in; } @media print { html, body { background: #fff !important; } }`}</style>

      <div className="mx-auto mb-5 flex max-w-[52rem] items-center justify-between gap-4 text-[14px] text-[#f5f2ee] print:hidden">
        <Link href="/" aria-label="Encrypted Finance home" className="opacity-90 transition-opacity hover:opacity-100">
          <img src="/logo.png" alt="Encrypted Finance" className="h-8 w-8" />
        </Link>
        <a href={PDF} download className="rounded-full bg-[#f5f2ee] px-4 py-2 font-medium text-[#1b1a19] transition-opacity hover:opacity-90">
          Download PDF
        </a>
      </div>

      <article
        style={SERIF}
        className="mx-auto max-w-[52rem] bg-white px-6 py-10 text-[16px] leading-[1.45] text-black shadow-[0_10px_60px_rgba(0,0,0,0.45)] sm:px-16 sm:py-16 sm:text-[17px] print:max-w-none print:p-0 print:text-[11.5pt] print:shadow-none [&_p]:text-justify [&_p]:hyphens-auto"
      >
        <header className="text-center">
          <h1 className="text-[1.6em] leading-tight font-bold">Encrypted Finance: A Private ZK Order Book on Elysium</h1>
          <p className="mt-4 !text-center">Encrypted Finance</p>
          <p className="!text-center text-[0.95em]">encrypted.finance</p>
          <p className="mt-1 !text-center text-[0.95em]">Version 1.0 · December 2026</p>
        </header>

        <div className="mx-auto mt-7 max-w-[40rem] text-[0.95em]">
          <p>
            <span className="font-bold">Abstract.</span> On-chain derivatives settle in seconds and need no custodian, but every
            wallet, position, entry and liquidation price is published for anyone to read. Centralised venues keep that information
            private, but they hold customer funds and settle slowly. We describe a perpetual futures exchange that aims to give
            traders both. The first stage is live: an email sign-in that creates a fresh wallet, private funding that breaks the link
            to a trader&apos;s existing wallets, one HYPE balance on Elysium, and leverage up to 1000x on BTC, ETH and three
            currency pairs, executed on established venues. The second stage, not yet live, is an order book on Elysium in which
            orders and positions exist on-chain only as cryptographic commitments, are matched in sealed batches, and are settled
            by zero-knowledge proofs that show each state change is valid without revealing size, price or owner. This paper
            describes what runs today, what is and is not private, the design of the order book, its trust assumptions and its
            risks.
          </p>
        </div>

        <Section n="1" title="Introduction">
          <p>
            Trading on a public blockchain has a cost that does not show up in fees. Every order and position is visible. A trader
            who opens a large position announces its size, its direction and the price at which it will be liquidated. Other
            participants can trade against that information, copy it, or push the price toward the liquidation level. The trader&apos;s
            wallet also links the position to every other transaction that wallet has made.
          </p>
          <p>
            Traders accept this because the alternative has its own costs. A centralised exchange keeps positions private, but it
            holds the funds, it can freeze or lose them, and it settles on its own ledger rather than on a public one. What is
            needed is a venue that settles on-chain without a custodian and still keeps each trader&apos;s positions to themselves.
          </p>
          <p>
            Bitcoin showed that value can move and settle without a trusted party [1]. Zero-knowledge proofs show it can do so
            without being seen. A contract can accept a state change, such as a trade, together
            with a short proof that the change follows the rules, without learning the values inside it. This has been shown for
            payments [2]. We apply the same idea to a leveraged order book.
          </p>
          <p>
            We build in two stages. The first stage puts the account, funding and trading experience in front of traders now,
            using established venues for execution. The second stage replaces that execution with the private order book, while the
            account, the balance and the sign-in stay the same. This paper is explicit about which parts are live and which are
            design.
          </p>
        </Section>

        <Section n="2" title="Accounts">
          <p>
            A trader signs in with an email address. Privy creates an embedded wallet for that sign-in. The wallet is new, so it has
            no history and no link to wallets the trader already uses. There is no seed phrase to store and no browser extension to
            install.
          </p>
          <p>
            Every transaction is signed in the trader&apos;s browser. The Encrypted Finance servers hold no key that can move a
            trader&apos;s funds, and no step of trading depends on such a key. A trader can export the wallet and use it elsewhere.
          </p>
        </Section>

        <Section n="3" title="Private Funding">
          <p>
            A fresh wallet is only private until it is funded. If a trader sends funds to it directly from a known wallet, the
            transfer links the two. To avoid this, deposits can be made through HYDE, a privacy layer that accepts funds from one
            address and releases them to another without an on-chain link between the two. The trading wallet receives HYPE on
            Elysium. Withdrawals leave as HYPE, either directly or through the same layer in reverse.
          </p>
          <p>
            Direct deposits are also supported. They are simpler, but they link the trading wallet to the sending wallet, and the
            app says so.
          </p>
        </Section>

        <Section n="4" title="Execution Today">
          <p>
            Until the order book is live, trades are executed on two existing perpetual venues. The trader sees one balance, one
            order form and one list of positions. The app routes each trade to the venue that lists the market.
          </p>
          <Figure n={1} caption="The path of a trade today. Each step is signed in the trader's browser.">
            <ExecutionFigure />
          </Figure>
          <Sub n="4.1" title="Markets and routing">
            <Table
              head={["Market", "Venue", "Chain", "Leverage"]}
              rows={[
                ["BTC/USD", "LeverUp", "Monad", "500x to 1000x"],
                ["ETH/USD", "LeverUp", "Monad", "500x to 1000x"],
                ["EUR/USD", "gTrade", "Arbitrum", "10x to 1000x"],
                ["GBP/USD", "gTrade", "Arbitrum", "10x to 1000x"],
                ["USD/JPY", "gTrade", "Arbitrum", "10x to 1000x"],
              ]}
            />
            <p>Exact limits, fees and funding are set by each venue and can change. The order form shows the terms in force.</p>
          </Sub>
          <Sub n="4.2" title="Collateral">
            <p>
              The balance is held in HYPE. When a trade opens, the required margin is converted to USDC through Relay and posted
              on the venue&apos;s chain. When the trade closes, the proceeds are converted back to HYPE. The trader never handles
              the intermediate chains or tokens.
            </p>
          </Sub>
          <Sub n="4.3" title="Price data">
            <p>
              Charts and live prices in the app come from Hyperliquid market data. Execution and liquidation prices are set by
              each venue&apos;s own oracle, not by the app.
            </p>
          </Sub>
        </Section>

        <Section n="5" title="Privacy Model Today">
          <p>
            The first stage protects the link between a trader and their positions. It does not hide the positions themselves.
          </p>
          <Table
            head={["Information", "Today", "Why"]}
            rows={[
              ["Source of funds", "Private", "HYDE breaks the link between the source wallet and the trading wallet."],
              ["Identity", "Private", "The trading wallet is new and has no history. No KYC is requested."],
              ["Positions", "Public", "Positions settle on gTrade and LeverUp, where they are visible on-chain."],
              ["Order flow", "Public", "Orders reach the venue in the clear."],
            ]}
          />
          <p>
            An observer can see that some wallet holds a position, but not whose wallet it is, provided the trader funds through
            HYDE and does not link the wallet in other ways. Hiding the position itself requires the order book described next.
          </p>
        </Section>

        <Section n="6" title="The ZK Order Book">
          <p>
            The order book is not live. This section describes its design. The full circuits will be published and audited before
            launch, and details may change.
          </p>
          <Sub n="6.1" title="Notes and commitments">
            <p>
              Balances and positions are held as notes. A note is a small record, such as an amount of collateral or a position with
              its market, side, size, entry price and margin, together with its owner&apos;s key and a random value. The contract
              never stores a note. It stores a commitment to it, a hash that reveals nothing about the contents but cannot be
              opened to anything else:
            </p>
            <Eq>cm = H(market, side, size, entry, margin, owner, r)</Eq>
            <p>
              Commitments are kept in a Merkle tree on Elysium. To spend a note, its owner reveals a nullifier derived from the note
              and their secret key. The contract records nullifiers and rejects any it has seen before, which prevents a note from
              being spent twice without revealing which commitment it belonged to. This construction follows Zerocash [2].
            </p>
          </Sub>
          <Sub n="6.2" title="Orders">
            <p>
              A trader places an order by encrypting it to the matcher and attaching a proof that it is backed by an unspent
              collateral note with enough margin for its size and leverage. The contract and other traders learn only that a valid
              order exists. They do not learn its side, size, limit price or owner.
            </p>
          </Sub>
          <Sub n="6.3" title="Matching in sealed batches">
            <p>
              Orders are collected for a short interval and then matched together at a single clearing price per market, in the
              style of a frequent batch auction [4]. Because every order in a batch fills at the same price, there is no advantage
              in seeing an order a moment before others, and no order can be placed in front of another within a batch. The
              clearing price must fall within a band around the oracle price, which limits how far a batch can move from the
              market.
            </p>
            <Figure n={2} caption="One batch. Orders arrive sealed, are matched at one price, and settle with one proof.">
              <BatchFigure />
            </Figure>
          </Sub>
          <Sub n="6.4" title="Settlement proofs">
            <p>
              The matcher computes the fills and produces a single proof π for the batch. The proof shows that: each fill comes from
              a valid order signed by its owner; each fill respects its order&apos;s limit price; each new position has the margin its
              leverage requires; and the total of notes created equals the total of notes spent, less fees. The contract verifies π,
              adds the new commitments to the tree, and records the spent nullifiers. Proof systems with short proofs and fast
              verification, such as Groth16 [3] or PLONK [5], make this practical on-chain.
            </p>
            <p>
              What a batch makes public is limited to the new Merkle root, the nullifiers, the clearing price and the total volume
              matched. Who traded, in which direction and at what size is not published.
            </p>
          </Sub>
          <Sub n="6.5" title="Funding">
            <p>
              Perpetual futures charge a periodic funding payment between longs and shorts to keep the contract price close to the
              index. In the order book, funding accrues to a public per-market index. Each position note records the index at
              entry, and the payment is settled inside the proof whenever the position is changed or closed, so no individual
              payment is published.
            </p>
          </Sub>
          <Sub n="6.6" title="Liquidations">
            <p>
              A position must be closed when its losses approach its margin. In a public book anyone can see this and act. In a
              private book no outsider can, because the liquidation price is hidden. In the first version, a position note also
              carries its liquidation price encrypted to a liquidation committee. When the oracle price crosses that level, a
              committee member submits a proof that the committed position is past liquidation, and the contract closes it at the
              oracle price.
            </p>
            <p>
              This means the committee can see positions, though it cannot move funds or forge trades. It is a trust assumption, and
              we state it as one in Section 7. Removing it, for example with threshold decryption so that no single member sees a
              position, is part of the research plan.
            </p>
          </Sub>
          <Sub n="6.7" title="Deposits and withdrawals">
            <p>
              A deposit of HYPE creates a new collateral note. A withdrawal spends one and pays HYPE to any address the owner
              chooses. Combined with private funding, this means a trader&apos;s positions are linked neither to their source of
              funds nor to where they withdraw.
            </p>
          </Sub>
        </Section>

        <Section n="7" title="Trust Assumptions">
          <p>We list what each party can and cannot do, for each stage.</p>
          <Table
            head={["Party", "Can", "Cannot"]}
            rows={[
              ["Encrypted Finance (today)", "Run the app and choose the routing", "Sign for or move a trader's funds"],
              ["Venues (today)", "Execute, liquidate and see positions", "Link a position to the trader if funding was private"],
              ["HYDE (today)", "Process private deposits and withdrawals", "Move funds outside the deposit flow"],
              ["Matcher (order book)", "See orders in its batch; delay a batch", "Forge a fill, change a price outside the band, take funds"],
              ["Liquidation committee", "See positions; trigger liquidations", "Liquidate a solvent position or take funds"],
              ["Contract (order book)", "Verify proofs and hold collateral", "Read the contents of any note"],
            ]}
          />
          <p>
            In the first version of the order book the matcher sees the orders in its batch. A malicious matcher could leak them
            but could not alter a trade. Distributing the matcher, so that no single party sees an order before it is matched, is a
            goal for later versions.
          </p>
        </Section>

        <Section n="8" title="Leverage and Liquidation">
          <p>
            Leverage L multiplies price moves. If the price moves against a position by a fraction δ, the position loses roughly
            L·δ of its margin. Ignoring fees and the maintenance buffer each venue keeps, a position is liquidated when
          </p>
          <Eq>L · δ ≥ 1, &nbsp;that is, &nbsp;δ ≥ 1 / L</Eq>
          <Table
            head={["Leverage", "Adverse move that liquidates (approx.)"]}
            rows={[
              ["10x", "10%"],
              ["100x", "1%"],
              ["500x", "0.2%"],
              ["1000x", "0.1%"],
            ]}
          />
          <p>
            In practice the move is smaller, because opening fees and the maintenance buffer are taken from the margin first. The
            app shows each position&apos;s liquidation price. At the highest leverage, ordinary price noise is enough to close a
            position.
          </p>
        </Section>

        <Section n="9" title="$ENCRYPT">
          <p>
            $ENCRYPT is the Encrypted Finance token. Contract address:{" "}
            <a href={ENCRYPT_TOKEN_URL} className="break-all underline">
              {ENCRYPT_TOKEN_ADDRESS}
            </a>
            . This paper makes no promise about the token&apos;s utility, value or returns.
          </p>
        </Section>

        <Section n="10" title="Roadmap">
          <Table
            head={["Stage", "Status", "Work"]}
            rows={[
              ["Today", "Live", "Email sign-in, private funding through HYDE, one HYPE balance, five markets up to 1000x"],
              ["Next", "In development", "ZK order book on testnet, circuits published, security audit"],
              ["Then", "After the audit passes", "ZK order book on mainnet, execution moves to Elysium, more markets"],
            ]}
          />
          <p>
            When the order book launches, the sign-in, the wallet and the HYPE balance stay the same. Only the place where trades
            execute changes.
          </p>
        </Section>

        <Section n="11" title="Risks">
          <ul className="list-disc space-y-1.5 pl-6">
            <li>Leverage. A small move can liquidate a position and lose the whole margin.</li>
            <li>Third-party venues. Trades today depend on the contracts, oracles and uptime of gTrade and LeverUp.</li>
            <li>Private funding. Privacy of funding depends on HYDE working as described and on how the trader uses it.</li>
            <li>Cross-chain steps. Conversion and routing between chains add delay and smart contract risk.</li>
            <li>Cryptography. Bugs in circuits or proof systems could allow invalid state changes. This is why an audit gates launch.</li>
            <li>Roadmap. The order book is in development and may change, be delayed, or not ship as described.</li>
          </ul>
        </Section>

        <Section n="12" title="Conclusion">
          <p>
            We have described a perpetual futures exchange that aims to combine the privacy traders expect from centralised venues
            with the speed and self-custody of on-chain settlement. The first stage is live and makes the trader private: a new
            wallet, private funding and one balance, with execution on established venues. The second stage makes the trade
            private: orders and positions held as commitments, matched in sealed batches and settled by zero-knowledge proofs on
            Elysium. We have stated which parts depend on trust and how we intend to reduce them.
          </p>
        </Section>

        <section className="mt-8 break-inside-avoid">
          <h2 className="mb-2 text-[1.08em] font-bold break-after-avoid">References</h2>
          <ol className="space-y-1 text-[0.92em]">
            <li>[1] S. Nakamoto, &quot;Bitcoin: A Peer-to-Peer Electronic Cash System,&quot; 2008.</li>
            <li>
              [2] E. Ben-Sasson, A. Chiesa, C. Garman, M. Green, I. Miers, E. Tromer, M. Virza, &quot;Zerocash: Decentralized
              Anonymous Payments from Bitcoin,&quot; IEEE Symposium on Security and Privacy, 2014.
            </li>
            <li>
              [3] J. Groth, &quot;On the Size of Pairing-based Non-interactive Arguments,&quot; EUROCRYPT, 2016.
            </li>
            <li>
              [4] E. Budish, P. Cramton, J. Shim, &quot;The High-Frequency Trading Arms Race: Frequent Batch Auctions as a Market
              Design Response,&quot; Quarterly Journal of Economics, 2015.
            </li>
            <li>
              [5] A. Gabizon, Z. Williamson, O. Ciobotaru, &quot;PLONK: Permutations over Lagrange-bases for Oecumenical
              Noninteractive arguments of Knowledge,&quot; 2019.
            </li>
          </ol>
          <p className="mt-6 text-[0.85em] italic">This paper is not financial advice.</p>
        </section>
      </article>
    </main>
  );
}
