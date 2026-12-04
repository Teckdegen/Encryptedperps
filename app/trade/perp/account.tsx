"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPublicClient, erc20Abi, http, type PublicClient, type WalletClient } from "viem";
import { useAuth } from "../../../lib/auth";
import { api, chainOf, NODE_URL, preloadProvers, ready, tiersOf, type NodeConfig, type NodePrices } from "../../../lib/testnet/client";
import { AccountScanner, keysFromSignature, SIGN_MESSAGE, type Account, type Keys, type Scan, type Tiers } from "../../../lib/testnet/zk";

/**
 * The private account. Everything here is rebuilt in this browser: the node serves public chain
 * data (notes, nullifiers, sealed orders, batch results) and this browser's key finds and opens
 * the user's own notes. Nothing private leaves the browser.
 */

export type Terms = {
  maxLev: number;
  /** trading fee, percent of position size, charged on open and on close */
  feeP: number;
  /** maintenance margin, fraction of position size */
  mm: number;
  /** relayer fee per order and per withdrawal, USD */
  relayOpen: number;
  relayWithdraw: number;
  tiers: Tiers;
};

type Ctx = {
  cfg: NodeConfig | null;
  terms: Terms | null;
  /** oracle prices (8 decimals) per market index, as the next batch will see them */
  prices: NodePrices | null;
  scan: Scan | null;
  keys: Keys | null;
  acct: Account | null;
  /** total open interest across all markets, USD 6dp, read from the contract (rounded up there) */
  oi: bigint | null;
  /** public wallet on the trading chain */
  wallet: { usdc: bigint; gas: bigint } | null;
  nodeDown: boolean;
  unlocking: boolean;
  unlockError: string | null;
  unlock: () => Promise<void>;
  refresh: () => void;
  pc: PublicClient | null;
  signer: () => Promise<WalletClient>;
  explorerTx: (hash: string) => string | null;
};

const none: Ctx = {
  cfg: null, terms: null, prices: null, oi: null, scan: null, keys: null, acct: null, wallet: null, nodeDown: false, unlocking: false, unlockError: null,
  unlock: async () => {}, refresh: () => {}, pc: null, signer: () => Promise.reject(new Error("Connect a wallet first.")), explorerTx: () => null,
};
const AccountCtx = createContext<Ctx>(none);
export const useAccount = () => useContext(AccountCtx);

const SESSION_KEY = "ef:acct:";

const OI_ABI = [{ type: "function", name: "openInterestNotional", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] }] as const;

export const usd6 = (x: bigint) => Number(x) / 1e6;
export const px8 = (x: bigint) => Number(x) / 1e8;

/**
 * The leverage the trader picked. A position note's collateral is net of the opening fee (taken
 * from margin when it fills), so size / collateral reads high: 1000x on $10 with a $2 fee would
 * show as 1250x. Add the fee back for notes that already paid it.
 */
export function leverageOf(size: bigint, collateral: bigint, feeBps: bigint, feePaid: boolean) {
  const margin = feePaid ? collateral + (size * feeBps) / 10_000n : collateral;
  return margin > 0n ? Math.round(Number(size) / Number(margin)) : 0;
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const { authenticated, address, walletOn, silentSign } = useAuth();
  const [cfg, setCfg] = useState<NodeConfig | null>(null);
  const [prices, setPrices] = useState<NodePrices | null>(null);
  const [scan, setScan] = useState<Scan | null>(null);
  const [nodeDown, setNodeDown] = useState(false);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((t) => t + 1), []);

  // public data from the node: config once, prices and the chain scan every few seconds
  useEffect(() => {
    let alive = true;
    let misses = 0;
    const load = async () => {
      const [p, s, c] = await Promise.allSettled([api.prices(), api.scan(), cfg ? Promise.resolve(cfg) : api.config()]);
      if (!alive) return;
      if (p.status === "fulfilled") setPrices(p.value);
      if (s.status === "fulfilled") setScan(s.value);
      if (c.status === "fulfilled" && !cfg) setCfg(c.value);
      // one failed poll is normal on a busy testnet; only say it is down after several in a row
      misses = p.status === "rejected" && s.status === "rejected" ? misses + 1 : 0;
      setNodeDown(misses >= 3);
    };
    void load();
    const t = window.setInterval(load, 4000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [cfg, tick]);

  const chain = useMemo(() => (cfg ? chainOf(cfg) : null), [cfg]);
  const pc = useMemo(() => (chain ? (createPublicClient({ chain, transport: http(chain.rpcUrls.default.http[0]) }) as PublicClient) : null), [chain]);
  const signer = useCallback(() => (chain ? walletOn(chain) : Promise.reject(new Error("Still connecting to the network."))), [chain, walletOn]);

  // open interest straight from the contract: the chain only keeps the total, rounded up
  const [oi, setOi] = useState<bigint | null>(null);
  useEffect(() => {
    if (!cfg || !pc) return;
    let alive = true;
    const load = () =>
      pc.readContract({ address: cfg.perps, abi: OI_ABI, functionName: "openInterestNotional" }).then((v) => alive && setOi(v)).catch(() => {});
    void load();
    const t = window.setInterval(load, 8000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [cfg, pc, tick]);

  // public wallet balances
  const [wallet, setWallet] = useState<{ usdc: bigint; gas: bigint } | null>(null);
  useEffect(() => {
    if (!address || !cfg || !pc) return;
    let alive = true;
    const load = () =>
      Promise.all([pc.readContract({ address: cfg.usdc, abi: erc20Abi, functionName: "balanceOf", args: [address] }), pc.getBalance({ address })])
        .then(([usdc, gas]) => alive && setWallet({ usdc, gas }))
        .catch(() => {});
    void load();
    const t = window.setInterval(load, 8000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [address, cfg, pc, tick]);

  // load the prover's shared files now, so opening the account does not wait for them
  useEffect(() => {
    void ready().catch(() => {});
  }, []);

  // the private key: from two signatures of a fixed message. A wallet that signs the same message
  // the same way every time (RFC 6979) gives the same key on every device. It is kept for this
  // browser tab only (sessionStorage), so a reload does not ask for signatures again; closing the
  // tab forgets it.
  const [opened, setOpened] = useState<{ address: string; keys: Keys } | null>(null);
  useEffect(() => {
    if (!address || opened?.address === address) return;
    const sig = window.sessionStorage.getItem(SESSION_KEY + address.toLowerCase());
    if (!sig) return;
    let alive = true;
    // deriving the key needs the shared constants loaded first
    ready()
      .then(() => alive && setOpened({ address, keys: keysFromSignature(sig as `0x${string}`) }))
      .catch((e) => console.error("restore private account:", e));
    return () => {
      alive = false;
    };
  }, [address, opened]);
  const keys = authenticated && opened && opened.address === address ? opened.keys : null;
  // once the account is open a trade is likely: fetch the open and close provers in the background
  useEffect(() => {
    if (keys) preloadProvers();
  }, [keys]);
  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const unlock = useCallback(async () => {
    if (!address || !chain) return;
    setUnlocking(true);
    setUnlockError(null);
    try {
      await ready();
      const wc = await walletOn(chain);
      const a = await wc.signMessage({ account: wc.account!, message: SIGN_MESSAGE });
      const b = await wc.signMessage({ account: wc.account!, message: SIGN_MESSAGE });
      if (a !== b) throw new Error("Your wallet gives a different signature each time, so it cannot hold a private account.");
      window.sessionStorage.setItem(SESSION_KEY + address.toLowerCase(), a);
      setOpened({ address, keys: keysFromSignature(a) });
    } catch (e) {
      setUnlockError((e as Error).message.split("\n")[0]);
    } finally {
      setUnlocking(false);
    }
  }, [address, chain, walletOn]);

  // a wallet that signs without a prompt (local dev wallet) opens it right away; a real wallet
  // waits for the user to press "Open private account", so a connect never pops up signatures
  const tried = useRef<string | null>(null);
  useEffect(() => {
    if (!silentSign || !authenticated || !address || !chain || keys || tried.current === address) return;
    tried.current = address;
    const id = window.setTimeout(() => void unlock(), 0);
    return () => window.clearTimeout(id);
  }, [silentSign, authenticated, address, chain, keys, unlock]);

  // the private account, rebuilt from the scan with this browser's key
  const feeBps = cfg?.risk.feeBps;
  const scanner = useMemo(() => (keys && feeBps ? new AccountScanner(keys, BigInt(feeBps)) : null), [keys, feeBps]);
  // A rebuild is never thrown away when a newer scan arrives (that could starve a slow device,
  // since the scan refreshes every few seconds): it finishes and shows, then the newest scan runs.
  const [acctOf, setAcct] = useState<{ scanner: AccountScanner; a: Account } | null>(null);
  const latest = useRef<Scan | null>(null);
  const running = useRef<AccountScanner | null>(null);
  useEffect(() => {
    latest.current = scan;
    if (!scanner || !scan || running.current === scanner) return;
    running.current = scanner;
    void (async () => {
      try {
        await ready(); // the account's hashes need the shared constants loaded
        let done: Scan | null = null;
        while (latest.current && latest.current !== done && running.current === scanner) {
          done = latest.current;
          const a = await scanner.account(done);
          if (running.current === scanner) setAcct({ scanner, a });
        }
      } catch (e) {
        console.error("private account:", e);
      } finally {
        if (running.current === scanner) running.current = null;
      }
    })();
  }, [scanner, scan]);
  const acct = acctOf && acctOf.scanner === scanner ? acctOf.a : null;

  const terms = useMemo<Terms | null>(() => {
    if (!cfg) return null;
    const tiers = tiersOf(cfg);
    return {
      maxLev: Number(tiers.lev0),
      feeP: Number(cfg.risk.feeBps) / 100,
      mm: Number(cfg.risk.mmBps) / 10_000,
      relayOpen: usd6(BigInt(cfg.relayFee.open)),
      relayWithdraw: usd6(BigInt(cfg.relayFee.withdraw)),
      tiers,
    };
  }, [cfg]);

  const explorerTx = useCallback((hash: string) => (cfg?.explorer ? `${cfg.explorer}${hash}` : null), [cfg]);

  const value = useMemo<Ctx>(
    () => ({
      cfg, terms, prices, oi, scan, nodeDown, pc, signer, explorerTx, refresh, unlock, unlocking, unlockError,
      keys: authenticated ? keys : null,
      acct: authenticated ? acct : null,
      wallet: authenticated ? wallet : null,
    }),
    [cfg, terms, prices, oi, scan, nodeDown, pc, signer, explorerTx, refresh, unlock, unlocking, unlockError, authenticated, keys, acct, wallet],
  );
  return <AccountCtx.Provider value={value}>{children}</AccountCtx.Provider>;
}

export { NODE_URL };
