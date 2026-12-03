import { erc20Abi, parseUnits, zeroAddress, type WalletClient } from "viem";
import { findPerp, type PerpMarket } from "../hl";
import { CHAINS, NATIVE, publicClient, readChainBalance, type ChainKey, type VenueChainKey } from "./chains";
import { closeGtrade, openGtrade } from "./gtrade";
import { closeLeverUp, openLeverUp } from "./leverup";
import { relayExecute, relayQuote, type RelayQuote } from "./relay";

/**
 * Order flows, run in the user's browser and signed silently by their Privy embedded wallet
 * (headless: no wallet popups). Users only hold funds on Elysium; opening converts them into
 * USDC collateral on the venue chain, closing returns proceeds to Elysium.
 */
export type PayAsset = "HYPE" | "USDC";
export type WalletFor = (chain: ChainKey) => Promise<WalletClient>;

export const payCurrency = (a: PayAsset) => (a === "HYPE" ? NATIVE : CHAINS.elysium.usdc);
export const venueChain = (m: PerpMarket): VenueChainKey => (m.venue === "leverup" ? "monad" : "arbitrum");
const ELYSIUM_GAS_RESERVE = 0.003;

/* A lock so the resume check never sweeps funds that an order in another tab is about to use. */
const LOCK = "ef:flow";
function lock(address: string) {
  try {
    window.localStorage.setItem(LOCK, JSON.stringify({ address: address.toLowerCase(), at: Date.now() }));
  } catch {}
}
function unlock() {
  try {
    window.localStorage.removeItem(LOCK);
  } catch {}
}
export function flowRunning(address: string) {
  try {
    const l = JSON.parse(window.localStorage.getItem(LOCK) ?? "null") as { address: string; at: number } | null;
    return Boolean(l && l.address === address.toLowerCase() && Date.now() - l.at < 10 * 60_000);
  } catch {
    return false;
  }
}

export type OpenQuote = { payAmount: number; payAsset: PayAsset; payUsd: number; feeUsd: number; route: RelayQuote | null };

/** How much of the Elysium balance funds this position's USDC collateral. */
export async function quoteOpen(address: `0x${string}`, market: PerpMarket, marginUsd: number, payAsset: PayAsset): Promise<OpenQuote> {
  if (!(marginUsd > 0)) throw new Error("Enter an amount.");
  const chain = venueChain(market);
  const here = await readChainBalance(chain, address);
  const needGas = here.gas < CHAINS[chain].minGas;
  let need = Math.max(0, marginUsd * 1.003 - here.usdc); // 0.3% cushion for rounding
  if (need === 0 && !needGas) return { payAmount: 0, payAsset, payUsd: 0, feeUsd: 0, route: null };
  if (need < 1) need = 1;
  const route = await relayQuote({
    user: address,
    from: "elysium",
    to: chain,
    fromCurrency: payCurrency(payAsset),
    toCurrency: CHAINS[chain].usdc,
    amount: parseUnits(need.toFixed(6), 6),
    exact: "output",
    topupGas: needGas,
  });
  return { payAmount: route.amountIn, payAsset, payUsd: route.amountInUsd, feeUsd: route.feeUsd + route.gasTopupUsd, route };
}

async function waitForUsdc(chain: VenueChainKey, address: `0x${string}`, min: number, timeoutMs = 120_000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if ((await readChainBalance(chain, address)).usdc >= min) return;
    await new Promise((r) => setTimeout(r, 2500));
  }
  throw new Error("This is taking longer than usual. Your funds are safe; try again in a minute.");
}

export async function openPosition(
  address: `0x${string}`,
  walletFor: WalletFor,
  args: { market: PerpMarket; side: "long" | "short"; marginUsd: number; leverage: number; payAsset: PayAsset; takeProfit?: number; stopLoss?: number },
  progress: (stage: "preparing" | "placing") => void,
) {
  const chain = venueChain(args.market);
  lock(address);
  try {
    progress("preparing");
    // a return sweep started on page load would move the USDC this order is about to use
    await sweeping?.catch(() => {});
    const q = await quoteOpen(address, args.market, args.marginUsd, args.payAsset);
    if (q.route) {
      const bal = await readChainBalance("elysium", address);
      const short = args.payAsset === "HYPE" ? bal.gas < q.payAmount + ELYSIUM_GAS_RESERVE : bal.usdc < q.payAmount || bal.gas < ELYSIUM_GAS_RESERVE;
      if (short) throw new Error(`Not enough ${args.payAsset} for this order.`);
      await relayExecute({ quote: q.route, from: "elysium", wc: await walletFor("elysium") });
      await waitForUsdc(chain, address, args.marginUsd);
    }

    progress("placing");
    try {
      const wc = await walletFor(chain);
      const common = { wc, owner: address, isLong: args.side === "long", marginUsd: args.marginUsd, leverage: args.leverage, takeProfit: args.takeProfit, stopLoss: args.stopLoss };
      return args.market.venue === "leverup"
        ? await openLeverUp({ ...common, pairBase: args.market.venueRef as `0x${string}` })
        : await openGtrade({ ...common, pairIndex: args.market.venueRef as number });
    } catch (e) {
      // the collateral is already on the venue chain: say so instead of leaving the user guessing
      if (q.route) throw new Error(`The order was not placed, but your funds are safe: ${args.marginUsd.toFixed(2)} USDC is waiting in your account and will return to your balance. ${e instanceof Error ? e.message : ""}`.trim());
      throw e;
    }
  } finally {
    unlock();
  }
}

/** Closes, waits for the payout, then returns every USDC on that chain to Elysium. */
export async function closePosition(address: `0x${string}`, walletFor: WalletFor, args: { marketId: string; id: string | number; receive: PayAsset }) {
  const market = findPerp(args.marketId);
  if (!market) throw new Error("Unknown market.");
  const chain = venueChain(market);
  lock(address);
  try {
    const before = (await readChainBalance(chain, address)).usdc;
    const wc = await walletFor(chain);
    if (market.venue === "leverup") await closeLeverUp(wc, address, args.id as `0x${string}`);
    else await closeGtrade(wc, address, Number(args.id), market.venueRef as number);
    const end = Date.now() + 120_000; // the venue settles the close in a second transaction
    while (Date.now() < end) {
      if ((await readChainBalance(chain, address)).usdc > before) break;
      await new Promise((r) => setTimeout(r, 3000));
    }
    await sweepToElysium(address, walletFor, chain, args.receive);
  } finally {
    unlock();
  }
}

/** Moves every USDC on a venue chain back to Elysium. Leaves gas behind. */
let sweeping: Promise<boolean> | null = null;
export function sweepToElysium(address: `0x${string}`, walletFor: WalletFor, chain: VenueChainKey, receive: PayAsset = "HYPE") {
  const run = (sweeping ?? Promise.resolve(false)).catch(() => false).then(() => sweepOnce(address, walletFor, chain, receive));
  const mine = run.finally(() => {
    if (sweeping === mine) sweeping = null;
  });
  sweeping = mine;
  return mine;
}

async function sweepOnce(address: `0x${string}`, walletFor: WalletFor, chain: VenueChainKey, receive: PayAsset) {
  const raw = await publicClient(chain).readContract({ address: CHAINS[chain].usdc, abi: erc20Abi, functionName: "balanceOf", args: [address] });
  if (raw < BigInt(1_000_000)) return false; // under $1: not worth the route fee
  const q = await relayQuote({ user: address, from: chain, to: "elysium", fromCurrency: CHAINS[chain].usdc, toCurrency: payCurrency(receive), amount: raw, exact: "input" });
  await relayExecute({ quote: q, from: chain, wc: await walletFor(chain) });
  return true;
}

/** Send HYPE or USDC from the Elysium balance. */
export async function sendOnElysium(walletFor: WalletFor, asset: PayAsset, to: string, amount: number) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(to) || to === zeroAddress) throw new Error("That address is not valid.");
  if (!(amount > 0)) throw new Error("Enter an amount.");
  const wc = await walletFor("elysium");
  const dest = to as `0x${string}`;
  const hash =
    asset === "HYPE"
      ? await wc.sendTransaction({ to: dest, value: parseUnits(amount.toFixed(18), 18), account: wc.account!, chain: CHAINS.elysium.chain })
      : await wc.writeContract({ address: CHAINS.elysium.usdc, abi: erc20Abi, functionName: "transfer", args: [dest, parseUnits(amount.toFixed(6), 6)], account: wc.account!, chain: CHAINS.elysium.chain });
  const receipt = await publicClient("elysium").waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error("The transfer failed.");
  return hash;
}
