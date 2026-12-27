"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2, AlertCircle } from "lucide-react";
import {
  formatInrFromPaise,
  transferSchema,
  type TransferResponse,
  type WalletResponse,
} from "@payment-platform/shared";
import { CustomerShell } from "@/components/CustomerShell";

function parseRupeesToPaise(input: string): number | null {
  const trimmed = input.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const [whole, frac = ""] = trimmed.split(".");
  const rupees = Number.parseInt(whole ?? "0", 10);
  const paise = Number.parseInt(frac.padEnd(2, "0"), 10);
  return rupees * 100 + paise;
}

export default function TransferPage() {
  const [wallet, setWallet] = useState<WalletResponse | null>(null);
  const [destWalletId, setDestWalletId] = useState("");
  const [amountInr, setAmountInr] = useState("");
  const [step, setStep] = useState<"form" | "review" | "result">("form");
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<TransferResponse | null>(null);

  useEffect(() => {
    fetch("/api/proxy/wallets/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: WalletResponse | null) => setWallet(data))
      .catch(() => null);
  }, []);

  const parsedPaise = parseRupeesToPaise(amountInr);
  const parsedDest = Number.parseInt(destWalletId, 10);

  function handleReview() {
    setError(null);
    if (!wallet) {
      setError("You must create an INR wallet before transferring.");
      return;
    }
    if (parsedPaise === null) {
      setError("Enter a valid INR amount (up to 2 decimal places).");
      return;
    }
    const validation = transferSchema.safeParse({
      sourceWalletId: wallet.id,
      destinationWalletId: parsedDest,
      amountPaise: parsedPaise,
    });
    if (!validation.success) {
      setError(validation.error.issues[0]?.message ?? "Invalid transfer details");
      return;
    }
    // Generate one UUID per intentional transfer attempt
    setIdempotencyKey(crypto.randomUUID());
    setStep("review");
  }

  async function handleConfirm() {
    if (!wallet || parsedPaise === null || !idempotencyKey) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/proxy/transfers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({
          sourceWalletId: wallet.id,
          destinationWalletId: parsedDest,
          amountPaise: parsedPaise,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message ?? "Transfer failed");
        return;
      }
      setResult(data as TransferResponse);
      setStep("result");
    } catch {
      setError("Network error. You can safely retry using the same idempotency key.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleReset() {
    setDestWalletId("");
    setAmountInr("");
    setIdempotencyKey(null);
    setResult(null);
    setError(null);
    setStep("form");
  }

  return (
    <CustomerShell>
      <div className="max-w-lg space-y-6">
        <h1 className="text-2xl font-semibold text-slate-900">Send Money</h1>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {step === "form" && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="text-xs text-slate-500">
              Source Wallet: {wallet ? `#${wallet.id} (${formatInrFromPaise(wallet.balancePaise)})` : "None"}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Destination Wallet ID
              </label>
              <input
                type="number"
                min={1}
                value={destWalletId}
                onChange={(e) => setDestWalletId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                placeholder="e.g. 2"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Amount (INR)
              </label>
              <input
                type="text"
                value={amountInr}
                onChange={(e) => setAmountInr(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                placeholder="e.g. 1500.00"
              />
            </div>
            <button
              type="button"
              onClick={handleReview}
              className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-lg"
            >
              Review Transfer
            </button>
          </div>
        )}

        {step === "review" && wallet && parsedPaise !== null && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Confirm Transfer</h2>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">From Wallet</dt>
                <dd className="font-medium">#{wallet.id}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">To Wallet</dt>
                <dd className="font-medium">#{parsedDest}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Amount</dt>
                <dd className="font-semibold text-slate-900">{formatInrFromPaise(parsedPaise)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Idempotency Key</dt>
                <dd className="font-mono text-xs text-slate-600">{idempotencyKey}</dd>
              </div>
            </dl>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setStep("form")}
                disabled={submitting}
                className="flex-1 py-2 px-4 border border-slate-300 text-slate-700 text-sm font-medium rounded-lg"
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={submitting}
                className="flex-1 py-2 px-4 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-lg disabled:opacity-50"
              >
                {submitting ? "Processing..." : "Confirm & Send"}
              </button>
            </div>
          </div>
        )}

        {step === "result" && result && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-emerald-700">
              <CheckCircle2 className="w-5 h-5" />
              <h2 className="text-base font-semibold">Transfer {result.status}</h2>
            </div>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Reference</dt>
                <dd className="font-mono text-xs font-medium">{result.transactionReference}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Amount</dt>
                <dd className="font-semibold">{formatInrFromPaise(result.amountPaise)}</dd>
              </div>
            </dl>
            <div className="flex gap-3 pt-2">
              <Link
                href={`/transactions/${result.transactionReference}`}
                className="flex-1 text-center py-2 px-4 border border-slate-300 text-slate-700 text-sm font-medium rounded-lg"
              >
                View Details
              </Link>
              <button
                type="button"
                onClick={handleReset}
                className="flex-1 py-2 px-4 bg-slate-900 text-white text-sm font-medium rounded-lg"
              >
                New Transfer
              </button>
            </div>
          </div>
        )}
      </div>
    </CustomerShell>
  );
}
