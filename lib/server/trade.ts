import "server-only";
import { erc20Abi, parseUnits, zeroAddress } from "viem";
import { CHAINS, NATIVE, publicClient, readChainBalance, type VenueChainKey } from "../exec/chains";
import { closeGtrade, openGtrade } from "../exec/gtrade";
import { closeLeverUp, openLeverUp } from "../exec/leverup";
import { relayExecute, relayQuote, type RelayQuote } from "../exec/relay";
import { findPerp, type PerpMarket } from "../hl";
import { HttpError, serverWalletClient, type UserWallet } from "./privy";

export type PayAsset = "HYPE" | "USDC";
export const payCurrency = (a: PayAsset) => (a === "HYPE" ? NATIVE : CHAINS.elysium.usdc);
const venueChain = (m: PerpMarket): VenueChainKey => (m.venue === "leverup" ? "monad" : "arbitrum");

/** HYPE kept on Elysium for gas, never spent on collateral. */
const ELYSIUM_GAS_RESERVE = 0.003;

export function marketOrThrow(id: unknown): PerpMarket {
  const m = typeof id === "string" ? findPerp(id) : null;
  if (!m) throw new HttpError(400, "Unknown market.");
  return m;
}

export type OpenQuote = {
  /** what the user pays from their Elysium balance (0 if collateral is already in place) */
  payAmount: number;
  payAsset: PayAsset;
  payUsd: number;
  collateralUsd: number;
  feeUsd: number;
  route: RelayQuote | null;
};

/** How much of the user's Elysium balance funds this position's USDC collateral. */
export async function quoteOpen(w: UserWallet, market: PerpMarket, marginUsd: number, payAsset: PayAsset): Promise<OpenQuote> {
  if (!(marginUsd > 0)) throw new HttpError(400, "Enter an amount.");
  const chain = venueChain(market);
  const here = await readChainBalance(chain, w.address);
  const needGas = here.gas < CHAINS[chain].minGas;
  // collateral still missing on the venue chain (keep a 0.3% cushion for rounding)
  let need = Math.max(0, marginUsd * 1.003 - here.usdc);
  if (need === 0 && !needGas) return { payAmount: 0, payAsset, payUsd: 0, collateralUsd: marginUsd, feeUsd: 0, route: null };
  if (need < 1) need = 1; // smallest practical conversion (also covers a gas-only top-up)

  const route = await relayQuote({
    user: w.address,
    from: "elysium",
    to: chain,
    fromCurrency: payCurrency(payAsset),
    toCurrency: CHAINS[chain].usdc,
    amount: parseUnits(need.toFixed(6), 6),
    exact: "output",
    topupGas: needGas,
  });
  return { payAmount: route.amountIn, payAsset, payUsd: route.amountInUsd, collateralUsd: marginUsd, feeUsd: route.feeUsd + route.gasTopupUsd, route };
}

async function assertElysiumFunds(w: UserWallet, q: OpenQuote) {
  if (!q.route) return;
  const bal = await readChainBalance("elysium", w.address);
  if (q.payAsset === "HYPE" ? bal.gas < q.payAmount + ELYSIUM_GAS_RESERVE : bal.usdc < q.payAmount || bal.gas < ELYSIUM_GAS_RESERVE)
    throw new HttpError(400, `Not enough ${q.payAsset} on Elysium for this order.`);
}

async function waitForUsdc(chain: VenueChainKey, address: `0x${string}`, min: number, timeoutMs = 120_000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if ((await readChainBalance(chain, address)).usdc >= min) return;
    await new Promise((r) => setTimeout(r, 2500));
  }
  throw new HttpError(504, "Collateral is taking longer than usual to arrive. Your funds are safe; try again shortly.");
}

export async function openOnVenue(
  w: UserWallet,
  args: { market: PerpMarket; side: "long" | "short"; marginUsd: number; leverage: number; payAsset: PayAsset; takeProfit?: number; stopLoss?: number },
  progress: (stage: "preparing" | "placing") => void,
) {
  const { market } = args;
  const chain = venueChain(market);
  progress("preparing");
  const q = await quoteOpen(w, market, args.marginUsd, args.payAsset);
  if (q.route) {
    await assertElysiumFunds(w, q);
    await relayExecute({ quote: q.route, from: "elysium", wc: serverWalletClient(w, "elysium") });
    await waitForUsdc(chain, w.address, args.marginUsd);
  }

  progress("placing");
  const wc = serverWalletClient(w, chain);
  const common = { wc, owner: w.address, isLong: args.side === "long", marginUsd: args.marginUsd, leverage: args.leverage, takeProfit: args.takeProfit, stopLoss: args.stopLoss };
  const hash =
    market.venue === "leverup"
      ? await openLeverUp({ ...common, pairBase: market.venueRef as `0x${string}` })
      : await openGtrade({ ...common, pairIndex: market.venueRef as number });
  return { hash, chain };
}

/** Closes, waits for the venue to pay out, then returns all USDC on that chain to the user's Elysium balance. */
export async function closeOnVenue(
  w: UserWallet,
  args: { market: PerpMarket; id: string | number; receive: PayAsset },
  progress: (stage: "closing" | "settling") => void,
) {
  const chain = venueChain(args.market);
  const before = (await readChainBalance(chain, w.address)).usdc;
  progress("closing");
  const wc = serverWalletClient(w, chain);
  if (args.market.venue === "leverup") await closeLeverUp(wc, w.address, args.id as `0x${string}`);
  else await closeGtrade(wc, w.address, Number(args.id), args.market.venueRef as number);

  progress("settling");
  // the venue's keeper settles the close in a second transaction
  const end = Date.now() + 120_000;
  let now = before;
  while (Date.now() < end) {
    now = (await readChainBalance(chain, w.address)).usdc;
    if (now > before) break;
    await new Promise((r) => setTimeout(r, 3000));
  }
  await sweepToElysium(w, chain, args.receive);
}

/** Moves every USDC on a venue chain back to Elysium (as HYPE or USDC). Leaves gas behind. */
export async function sweepToElysium(w: UserWallet, chain: VenueChainKey, receive: PayAsset) {
  const raw = await publicClient(chain).readContract({ address: CHAINS[chain].usdc, abi: erc20Abi, functionName: "balanceOf", args: [w.address] });
  if (raw < BigInt(1_000_000)) return; // under $1: not worth the route fee
  const q = await relayQuote({ user: w.address, from: chain, to: "elysium", fromCurrency: CHAINS[chain].usdc, toCurrency: payCurrency(receive), amount: raw, exact: "input" });
  await relayExecute({ quote: q, from: chain, wc: serverWalletClient(w, chain) });
}

/** Send HYPE or USDC from the user's Elysium balance. */
export async function sendOnElysium(w: UserWallet, asset: PayAsset, to: `0x${string}`, amount: number) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(to) || to === zeroAddress) throw new HttpError(400, "That address is not valid.");
  if (!(amount > 0)) throw new HttpError(400, "Enter an amount.");
  const wc = serverWalletClient(w, "elysium");
  const pc = publicClient("elysium");
  const hash =
    asset === "HYPE"
      ? await wc.sendTransaction({ to, value: parseUnits(amount.toFixed(18), 18), account: wc.account!, chain: CHAINS.elysium.chain })
      : await wc.writeContract({ address: CHAINS.elysium.usdc, abi: erc20Abi, functionName: "transfer", args: [to, parseUnits(amount.toFixed(6), 6)], account: wc.account!, chain: CHAINS.elysium.chain });
  const receipt = await pc.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new HttpError(400, "The transfer failed.");
  return hash;
}
