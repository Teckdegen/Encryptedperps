"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BaseError, UserRejectedRequestError, type Hex } from "viem";
import { useAccount, useDisconnect, useWalletClient } from "wagmi";
import {
  TERMS_VERSION,
  buildTermsMessage,
  hasAcceptedTerms,
  saveTermsAcceptance,
} from "../../lib/terms-acceptance";

function toHexMessage(message: string): Hex {
  const bytes = new TextEncoder().encode(message);
  let hex = "0x";
  for (const byte of bytes) hex += byte.toString(16).padStart(2, "0");
  return hex as Hex;
}

function isRejected(err: unknown) {
  if (err instanceof UserRejectedRequestError) return true;
  if (err instanceof BaseError) {
    return err.walk((e) => e instanceof UserRejectedRequestError) instanceof UserRejectedRequestError;
  }
  const text = err instanceof Error ? err.message : String(err);
  return /user rejected|user denied|rejected the request|request rejected/i.test(text);
}

function errorText(err: unknown) {
  if (isRejected(err)) {
    return "Signature was rejected in the wallet. Accept again to continue.";
  }
  if (err instanceof BaseError) return err.shortMessage || err.message;
  if (err instanceof Error) return err.message;
  return "Could not request a signature. Try again.";
}

export default function TermsModal() {
  const { isConnected, address, status } = useAccount();
  const { disconnect } = useDisconnect();
  const { data: walletClient, refetch: refetchWalletClient } = useWalletClient();
  const [open, setOpen] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isConnected || !address) {
      setOpen(false);
      setAgreed(false);
      setError("");
      return;
    }
    setOpen(!hasAcceptedTerms(address));
    setAgreed(false);
    setError("");
  }, [isConnected, address]);

  if (!open || !address) return null;

  const accept = async () => {
    if (!agreed || busy) return;
    setBusy(true);
    setError("");
    const signedAt = new Date().toISOString();
    const message = buildTermsMessage(address, signedAt);

    try {
      let client = walletClient;
      if (!client) {
        const refreshed = await refetchWalletClient();
        client = refreshed.data ?? undefined;
      }
      if (!client) {
        throw new Error("Wallet is still connecting. Wait a moment, then Accept again.");
      }

      let signature: Hex;
      try {
        signature = await client.signMessage({ account: address, message });
      } catch (first) {
        if (isRejected(first)) throw first;
        signature = (await client.request({
          method: "personal_sign",
          params: [toHexMessage(message), address],
        })) as Hex;
      }

      saveTermsAcceptance({
        address,
        signature,
        message,
        signedAt,
        version: TERMS_VERSION,
      });
      setOpen(false);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 px-4 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="terms-title"
        className="w-full max-w-md border border-white/10 bg-[#141414] p-5 text-[#f5f5f5] shadow-2xl sm:p-6"
      >
        <h2 id="terms-title" className="text-[1.2rem] font-medium tracking-[-0.03em] text-white">
          Agree to continue
        </h2>
        <p className="mt-3 text-[14px] leading-[1.55] text-[#9a9a9a]">
          Before you trade on Encrypted Finance, confirm you agree to the{" "}
          <Link href="/terms" target="_blank" className="text-white underline underline-offset-2">
            Terms and conditions
          </Link>{" "}
          and{" "}
          <Link href="/privacy" target="_blank" className="text-white underline underline-offset-2">
            Privacy
          </Link>
          . Accepting asks your wallet for a signature. No gas, no transfer.
        </p>

        <label className="mt-5 flex cursor-pointer items-start gap-3 text-[13px] leading-[1.45] text-[#d4d4d4]">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(event) => {
              setAgreed(event.target.checked);
              setError("");
            }}
            className="mt-0.5 h-4 w-4 shrink-0 accent-white"
          />
          <span>
            I agree to the Encrypted Finance Terms and conditions and Privacy note, and I understand I can lose what I spend.
          </span>
        </label>

        {status === "connecting" || status === "reconnecting" ? (
          <p className="mt-3 text-[13px] text-[#8b8b8b]">Wallet connecting…</p>
        ) : null}
        {error ? <p className="mt-3 text-[13px] text-[#ff6b6b]">{error}</p> : null}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
          <button
            type="button"
            onClick={() => disconnect()}
            className="inline-flex h-10 items-center justify-center px-4 text-[13px] text-[#8b8b8b] hover:text-white"
          >
            Disconnect
          </button>
          <button
            type="button"
            disabled={!agreed || busy}
            onClick={accept}
            className="inline-flex h-10 items-center justify-center rounded-xl bg-white px-5 text-[13px] font-medium text-[#0b0b0b] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy ? "Check wallet…" : "Accept & sign"}
          </button>
        </div>
      </div>
    </div>
  );
}
