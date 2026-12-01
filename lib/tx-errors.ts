import {
  BaseError,
  ContractFunctionRevertedError,
  type Hash,
  type PublicClient,
  type TransactionReceipt,
  UserRejectedRequestError,
} from "viem";

/** Wait until mined; throw if the receipt status is not success. */
export async function waitForSuccessfulTx(
  client: PublicClient,
  hash: Hash,
): Promise<TransactionReceipt> {
  const receipt = await client.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") {
    throw new Error("Transaction reverted on-chain.");
  }
  return receipt;
}

export function isUserRejected(err: unknown) {
  if (err instanceof UserRejectedRequestError) return true;
  if (err instanceof BaseError) {
    return err.walk((e) => e instanceof UserRejectedRequestError) instanceof UserRejectedRequestError;
  }
  const text = err instanceof Error ? err.message : String(err);
  return /user rejected|user denied|rejected the request|request rejected|user cancelled|user canceled/i.test(
    text,
  );
}

function rawMessage(err: unknown) {
  if (err instanceof BaseError) {
    const reverted = err.walk((e) => e instanceof ContractFunctionRevertedError);
    if (reverted instanceof ContractFunctionRevertedError) {
      const reason =
        reverted.data?.errorName ||
        (typeof reverted.data === "object" && reverted.data && "reason" in reverted.data
          ? String((reverted.data as { reason?: string }).reason ?? "")
          : "");
      if (reason) return `${reverted.shortMessage} (${reason})`;
    }
    return err.shortMessage || err.message;
  }
  if (err instanceof Error) return err.message;
  return String(err);
}

/** Short, trader-facing copy for wallet / contract failures. */
export function humanizeTxError(err: unknown): string {
  if (isUserRejected(err)) return "Cancelled in your wallet.";

  const raw = rawMessage(err);
  const lower = raw.toLowerCase();

  if (
    lower.includes("0x63a05778") ||
    lower.includes("muldiv") ||
    lower.includes("prbmath") ||
    (lower.includes("overflow") && lower.includes("math"))
  ) {
    return "Size is too large for this outcome’s liquidity. Try a smaller amount or wider range.";
  }
  if (lower.includes("insufficient funds") || lower.includes("insufficient balance")) {
    return "Not enough funds for this trade (USDG or gas).";
  }
  if (lower.includes("transfer amount exceeds balance") || lower.includes("exceeds balance")) {
    return "USDG balance is too low for this trade.";
  }
  if (lower.includes("allowance") || lower.includes("erc20: insufficient allowance")) {
    return "USDG approval didn’t go through. Try again.";
  }
  if (
    lower.includes("slippage") ||
    lower.includes("maxcost") ||
    lower.includes("max cost") ||
    lower.includes("costexceeds") ||
    lower.includes("exceeds maximum") ||
    lower.includes("minproceeds") ||
    lower.includes("min proceeds")
  ) {
    return "Price moved — you’d get fewer shares than your slippage allows. Try again or raise slippage.";
  }
  if (lower.includes("market not active") || lower.includes("notactive") || lower.includes("paused")) {
    return "This market isn’t open for trading right now.";
  }
  if (lower.includes("nonce") && lower.includes("too low")) {
    return "Wallet nonce conflict — retry the transaction.";
  }
  if (lower.includes("network") || lower.includes("disconnected") || lower.includes("rpc")) {
    return "Network hiccup — check your connection and try again.";
  }
  if (lower.includes("reverted on-chain") || lower.includes("transaction reverted")) {
    return "Transaction reverted on-chain. Nothing was filled.";
  }

  const cleaned = raw
    .replace(/^execution reverted:\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || cleaned.length > 160) return "Transaction failed. Try again.";
  return cleaned;
}
