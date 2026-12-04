import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Whitepaper",
  description:
    "Encrypted Finance: a private, post-quantum perpetuals exchange on Elysium. Sealed orders, batch settlement with zero-knowledge proofs, and encryption and signatures built to outlast quantum computers.",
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

function SealFigure() {
  return (
    <svg viewBox="0 0 560 200" className="w-full max-w-[560px]" style={SERIF} role="img" aria-label="How an order is sealed">
      <Defs />
      <Box x={10} y={78} w={110} label="Order" sub="size, side, limit" />
      <Box x={150} y={78} w={110} label="AES-256 key" sub="fresh per order" />
      <Line x1={120} y1={100} x2={148} y2={100} />
      {[10, 78, 146].map((y, i) => (
        <g key={y}>
          <Box x={300} y={y} w={140} label={`Share ${i + 1}`} sub="ML-KEM-768 + secp256k1" />
          <Line x1={260} y1={100} x2={298} y2={y + 22} />
          <Box x={470} y={y} w={80} label={`Operator ${i + 1}`} />
          <Line x1={440} y1={y + 22} x2={468} y2={y + 22} />
        </g>
      ))}
    </svg>
  );
}

function BatchFigure() {
  return (
    <svg viewBox="0 0 560 250" className="w-full max-w-[560px]" style={SERIF} role="img" aria-label="One batch">
      <Defs />
      <Box x={10} y={10} w={120} label="Sealed order" sub="trader A" />
      <Box x={10} y={64} w={120} label="Sealed order" sub="trader B" />
      <Box x={10} y={118} w={120} label="Sealed order" sub="trader C" />
      <Box x={200} y={64} w={150} label="Operator quorum" sub="one price per market" />
      <Line x1={130} y1={32} x2={198} y2={78} />
      <Line x1={130} y1={86} x2={198} y2={86} />
      <Line x1={130} y1={140} x2={198} y2={94} />
      <Box x={410} y={64} w={140} label="Validity proof" sub="π, plus SLH-DSA approvals" />
      <Line x1={350} y1={86} x2={408} y2={86} />
      <Box x={200} y={190} w={350} label="Elysium contract" sub="verify π and signatures · add commitments · spend nullifiers" />
      <Line x1={480} y1={108} x2={480} y2={188} />
      <text x={70} y={215} textAnchor="middle" fontSize={11} fontStyle="italic">
        public: root, nullifiers,
      </text>
      <text x={70} y={230} textAnchor="middle" fontSize={11} fontStyle="italic">
        prices, rounded totals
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
          <h1 className="text-[1.6em] leading-tight font-bold">Encrypted Finance: Private, Post-Quantum Perpetuals</h1>
          <p className="mt-4 !text-center">Encrypted Finance</p>
          <p className="!text-center text-[0.95em]">encrypted.finance</p>
          <p className="mt-1 !text-center text-[0.95em]">Version 2.0 · December 2026</p>
        </header>

        <div className="mx-auto mt-7 max-w-[40rem] text-[0.95em]">
          <p>
            <span className="font-bold">Abstract.</span> On-chain derivatives settle without a custodian, but every position,
            entry and liquidation price is published for anyone to read. Encryption can hide them, yet anything written to a
            blockchain is kept forever, and a future quantum computer will open most of the encryption used in crypto today. We
            describe a perpetual futures exchange on Elysium in which orders and positions exist on-chain only as commitments and
            ciphertexts, are matched in sealed batches, and are settled by zero-knowledge proofs. Every ciphertext it publishes is
            sealed with post-quantum cryptography, and every batch is approved with post-quantum signatures, so a trade that is
            private today stays private after quantum computers arrive.
          </p>
        </div>

        <Section n="1" title="Introduction">
          <p>
            Trading on a public blockchain leaks. A trader who opens a large position announces its size, its direction and the
            price at which it will be liquidated. Others can trade against that information, copy it, or push the price toward the
            liquidation level. Zero-knowledge proofs remove the leak: a contract can accept a state change together with a short
            proof that it follows the rules, without learning the values inside it. This has been shown for payments [1], and we
            apply it to a leveraged order book.
          </p>
          <p>
            Hiding data is not the same as hiding it forever. Every ciphertext posted on-chain can be copied by anyone and stored.
            Shor&apos;s algorithm [2] lets a large quantum computer solve the elliptic curve and discrete logarithm problems behind
            the encryption and signatures most blockchains use. An adversary can therefore record encrypted orders today and read
            them once such a machine exists. This is known as harvest now, decrypt later. For a private exchange it is the central
            long term threat, because the privacy of a trade has to last as long as its record. Encrypted Finance is built so that
            it does.
          </p>
        </Section>

        <Section n="2" title="Overview">
          <p>
            A trader shields USDC once, from any wallet, into a private balance. From then on every action, opening, closing and
            withdrawing, is a zero-knowledge proof sent through a relayer and paid for from the private balance, so the
            trader&apos;s wallet never appears again. Orders are sealed so that only a quorum of operators can open them, and only
            after their batch is closed. Each batch clears at one price per market and settles with one proof, approved by the
            operators with both classical and post-quantum signatures.
          </p>
          <p>
            Markets are perpetual futures on crypto assets and currency pairs, settled in USDC. Each market is defined by an
            oracle price feed, a leverage schedule and an open interest cap, so new markets, including more currencies, are
            added over time without changing the protocol.
          </p>
          <Table
            head={["Information", "On-chain", "Protection"]}
            rows={[
              ["Order size, side, leverage, limit", "Hidden", "Post-quantum sealed to the operator quorum"],
              ["Positions and balances", "Hidden", "Commitments, with notes encrypted to the owner"],
              ["Owner of an order or position", "Hidden", "Proofs and nullifiers, sent by a relayer"],
              ["Entry and liquidation price", "Hidden", "Inside the position commitment"],
              ["Clearing price per market", "Public", "One price for every order in the batch"],
              ["Total open interest", "Rounded", "Published to the nearest $100,000"],
              ["Shield and withdrawal amounts", "Public", "Not linked to any position"],
            ]}
          />
        </Section>

        <Section n="3" title="Notes and Commitments">
          <p>
            Balances and positions are held as notes. A note records an amount of collateral, or a position with its market, side,
            size, entry price, margin and funding index, together with its owner&apos;s key and a random value. The contract never
            stores a note. It stores a commitment, a Poseidon hash [3] that reveals nothing about the contents and cannot be opened to
            anything else:
          </p>
          <Eq>cm = H(market, side, size, entry, margin, funding, owner, r)</Eq>
          <p>
            Commitments are kept in a Merkle tree on Elysium. To spend a note, its owner proves it is in the tree and reveals a
            nullifier derived from the note. The contract rejects any nullifier it has seen before, which prevents double spending
            without revealing which commitment was spent [1]. Each note is also published encrypted to its owner, so a trader can
            rebuild their whole account from chain data and a single signature, with no backup to keep.
          </p>
        </Section>

        <Section n="4" title="Orders and Sealed Batches">
          <Sub n="4.1" title="Sealing an order">
            <p>
              An order is committed on-chain and its contents are sealed to the operator committee. The trader attaches a proof
              that the order is backed by an unspent note with the margin its size and leverage require. The contract and other
              traders learn only that a valid order exists.
            </p>
            <Figure n={1} caption="An order is encrypted with a fresh key. The key is split three ways and each share is sealed to one operator with two locks.">
              <SealFigure />
            </Figure>
            <p>
              The order is encrypted with a fresh AES-256 key [4]. The key is split with Shamir secret sharing [5] so that any two of
              the three operators can rebuild it and one alone learns nothing. Each share is sealed to its operator as described in
              Section 6. Operators release their shares only for orders that are posted on-chain in a batch that is already closed
              to new orders, so nobody, not even a quorum, reads an order while others can still react to it.
            </p>
          </Sub>
          <Sub n="4.2" title="Matching">
            <p>
              Orders are collected into batches and matched together at a single clearing price per market, in the style of a
              frequent batch auction [6]. Every order in a batch fills at the same price, so there is no advantage in seeing an
              order a moment before others and no order can be placed in front of another.
            </p>
            <Figure n={2} caption="One batch. Orders arrive sealed, clear at one price per market, and settle with one proof.">
              <BatchFigure />
            </Figure>
          </Sub>
          <Sub n="4.3" title="Prices">
            <p>
              Each operator signs its own report of oracle prices for every market. The contract takes the median of a quorum of
              reports, rejects reports that disagree beyond a set spread, pauses new positions in a market after an unusually
              large move, and closes currency markets over the weekend.
            </p>
          </Sub>
        </Section>

        <Section n="5" title="Settlement">
          <p>
            For each batch the operators compute every fill and produce a single Groth16 proof [7]. The proof shows that each fill
            comes from a valid sealed order, respects its limit price and leverage tier, and that collateral is conserved after
            fees and funding. The contract verifies the proof and the operators&apos; approvals, adds the new commitments to the
            tree and records the spent nullifiers.
          </p>
          <Sub n="5.1" title="Hidden book state">
            <p>
              The exact open interest per market and the running balance between traders and the liquidity vault are kept
              private. They are held by the operators, committed on-chain, and carried from batch to batch inside the proof. The
              contract publishes only open interest rounded to $100,000 and moves money between traders and the vault in whole
              steps of $1,000, so a single trade cannot be read from the vault&apos;s balance.
            </p>
          </Sub>
          <Sub n="5.2" title="Funding">
            <p>
              Funding accrues to a public index per market, driven by the hidden skew between longs and shorts and capped at
              0.01% per hour. Each position records the index at entry and settles its funding inside the proof when it closes,
              so no individual payment is published.
            </p>
          </Sub>
          <Sub n="5.3" title="Liquidations">
            <p>
              Liquidations are checked against a smoothed mark price, so a single price spike does not close a position but a
              sustained move does. A liquidation is proven inside the batch proof like any other state change.
            </p>
          </Sub>
          <Sub n="5.4" title="Exit mode">
            <p>
              If no batch settles for six hours, the contract enters exit mode. Traders then close positions and withdraw on their
              own, with proofs they make themselves, at a reference price. No operator is needed to get funds out.
            </p>
          </Sub>
        </Section>

        <Section n="6" title="Quantum Security">
          <p>
            Every public key operation in Encrypted Finance that protects data on-chain is post-quantum, and each is combined with
            a classical scheme. A ciphertext stays closed, and a signature stays unforgeable, unless both the post-quantum and the
            classical scheme are broken.
          </p>
          <Sub n="6.1" title="Encryption">
            <p>
              Each order key share is sealed to its operator with ML-KEM-768, the NIST post-quantum key encapsulation standard
              [8], together with secp256k1 Diffie-Hellman. The sealing key is derived from both shared secrets. The hidden book
              state is sealed to each operator in the same way.
            </p>
            <p>
              A trader&apos;s own notes are encrypted with AES-256 under a key derived from the trader&apos;s viewing key. This is
              symmetric encryption. Grover&apos;s algorithm [9] at most halves its strength, which leaves a 256-bit key with a
              margin of 128 bits.
            </p>
          </Sub>
          <Sub n="6.2" title="Signatures">
            <p>
              Every batch must be approved by a quorum of operators, and each approval carries two signatures: ECDSA and SLH-DSA,
              the NIST hash based signature standard [10]. SLH-DSA relies only on the security of SHA-256 [11], which quantum computers
              do not break. The contract verifies both on-chain. An approval covers the new state of the book and the exact price
              reports used, and the approving operators must be exactly the operators whose prices were used, so every price that
              settles a batch is backed by a post-quantum signature from the operator that reported it.
            </p>
          </Sub>
          <Sub n="6.3" title="Proofs">
            <p>
              Groth16 proofs are perfectly zero-knowledge: a proof reveals nothing about the trade, even to an adversary with
              unlimited computing power. Recorded proofs therefore leak nothing to a future quantum computer. Their soundness rests
              on elliptic curve pairings, and unlike decryption, forging a proof cannot be done after the fact: it has to happen
              while the contract accepts that proof system. Moving the verifiers to hash based transparent proofs [12] completes the
              migration before such machines exist.
            </p>
          </Sub>
          <Table
            head={["Component", "Post-quantum protection", "Classical layer"]}
            rows={[
              ["Order encryption", "ML-KEM-768, key split two of three", "secp256k1"],
              ["Hidden book state", "ML-KEM-768, sealed per operator", "secp256k1"],
              ["Balances and positions", "AES-256", "None needed"],
              ["Batch approvals", "SLH-DSA, verified on-chain", "ECDSA"],
              ["Proof privacy", "Perfect zero knowledge", "Groth16"],
            ]}
          />
        </Section>

        <Section n="7" title="Operators and Trust">
          <p>
            Operators stake to join and run the committee. They generate the committee key together, so no single party ever
            holds it. We list what they can and cannot do.
          </p>
          <Table
            head={["Party", "Can", "Cannot"]}
            rows={[
              ["One operator", "Sign prices; hold one key share", "Read an order, forge a fill, take funds"],
              ["Two operators together", "Open orders after their batch closes", "Forge a fill or a price outside the rules, take funds"],
              ["Relayer", "Send a trader's proof and earn its fee", "Change the action or learn its contents"],
              ["Contract", "Verify proofs and signatures, hold collateral", "Read the contents of any note"],
            ]}
          />
          <p>
            Operators can delay batches but cannot steal or alter trades, and exit mode removes the need for them entirely if they
            stop. The remaining assumption is that two of the three operators do not collude to read orders.
          </p>
        </Section>

        <Section n="8" title="Leverage and Liquidation">
          <p>
            Leverage L multiplies price moves. If the price moves against a position by a fraction δ, the position loses roughly
            L·δ of its margin. Ignoring fees and the maintenance margin, a position is liquidated when
          </p>
          <Eq>L · δ ≥ 1, &nbsp;that is, &nbsp;δ ≥ 1 / L</Eq>
          <Table
            head={["Position size", "Maximum leverage", "Adverse move that liquidates (approx.)"]}
            rows={[
              ["Up to $100,000", "1000x", "0.1%"],
              ["Up to $1,000,000", "250x", "0.4%"],
              ["Above $1,000,000", "50x", "2%"],
            ]}
          />
          <p>
            The trading fee is 0.02% of notional on open and on close. At the highest leverage, ordinary price noise is enough to
            close a position.
          </p>
        </Section>

        <Section n="9" title="$ENCRYPT">
          <p>
            $ENCRYPT is the Encrypted Finance token. This paper makes no promise about the token&apos;s utility, value or
            returns.
          </p>
        </Section>

        <Section n="10" title="Risks">
          <ul className="list-disc space-y-1.5 pl-6">
            <li>Leverage. A small move can liquidate a position and lose the whole margin.</li>
            <li>Cryptography. Bugs in circuits, proof systems or contracts could allow invalid state changes.</li>
            <li>Operators. Two colluding operators can read orders once their batch closes. They cannot move funds.</li>
            <li>Oracles. Prices come from operator reports of external oracles and inherit their faults.</li>
            <li>Quantum computing. Proof soundness relies on elliptic curve pairings until the verifiers move to hash based proofs. Wallet and chain signatures face the same question.</li>
          </ul>
        </Section>

        <Section n="11" title="Conclusion">
          <p>
            We have described a perpetual futures exchange that keeps every order and position private, settles on-chain without
            a custodian, and is built for the long life of on-chain data. Orders are sealed to a threshold of operators with
            post-quantum encryption, matched in sealed batches, settled by zero-knowledge proofs and approved with post-quantum
            signatures. A trade made today stays private after quantum computers arrive.
          </p>
        </Section>

        <section className="mt-8 break-inside-avoid">
          <h2 className="mb-2 text-[1.08em] font-bold break-after-avoid">References</h2>
          <ol className="space-y-1 text-[0.92em]">
            <li>
              [1] E. Ben-Sasson, A. Chiesa, C. Garman, M. Green, I. Miers, E. Tromer, M. Virza, &quot;Zerocash: Decentralized
              Anonymous Payments from Bitcoin,&quot; IEEE Symposium on Security and Privacy, pp. 459–474, 2014.
            </li>
            <li>
              [2] P. W. Shor, &quot;Algorithms for Quantum Computation: Discrete Logarithms and Factoring,&quot; Proceedings of
              the 35th Annual Symposium on Foundations of Computer Science (FOCS), pp. 124–134, 1994.
            </li>
            <li>
              [3] L. Grassi, D. Khovratovich, C. Rechberger, A. Roy, M. Schofnegger, &quot;Poseidon: A New Hash Function for
              Zero-Knowledge Proof Systems,&quot; USENIX Security Symposium, 2021.
            </li>
            <li>[4] NIST, &quot;FIPS 197: Advanced Encryption Standard (AES),&quot; 2001, updated 2023.</li>
            <li>[5] A. Shamir, &quot;How to Share a Secret,&quot; Communications of the ACM, vol. 22, no. 11, pp. 612–613, 1979.</li>
            <li>
              [6] E. Budish, P. Cramton, J. Shim, &quot;The High-Frequency Trading Arms Race: Frequent Batch Auctions as a Market
              Design Response,&quot; Quarterly Journal of Economics, vol. 130, no. 4, pp. 1547–1621, 2015.
            </li>
            <li>
              [7] J. Groth, &quot;On the Size of Pairing-based Non-interactive Arguments,&quot; EUROCRYPT 2016, LNCS 9666, pp.
              305–326, 2016.
            </li>
            <li>[8] NIST, &quot;FIPS 203: Module-Lattice-Based Key-Encapsulation Mechanism Standard,&quot; August 2024.</li>
            <li>
              [9] L. K. Grover, &quot;A Fast Quantum Mechanical Algorithm for Database Search,&quot; Proceedings of the 28th Annual
              ACM Symposium on Theory of Computing (STOC), pp. 212–219, 1996.
            </li>
            <li>[10] NIST, &quot;FIPS 205: Stateless Hash-Based Digital Signature Standard,&quot; August 2024.</li>
            <li>[11] NIST, &quot;FIPS 180-4: Secure Hash Standard (SHS),&quot; 2015.</li>
            <li>
              [12] E. Ben-Sasson, I. Bentov, Y. Horesh, M. Riabzev, &quot;Scalable, Transparent, and Post-Quantum Secure
              Computational Integrity,&quot; IACR Cryptology ePrint Archive, Report 2018/046, 2018.
            </li>
          </ol>
        </section>
      </article>
    </main>
  );
}
