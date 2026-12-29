"use client";

import { useEffect, useState } from "react";
import { PlusCircle, CheckCircle2 } from "lucide-react";
import {
  formatDateTime,
  formatInrFromPaise,
  type TransferResponse,
  type WalletResponse,
} from "@payment-platform/shared";
import { CustomerShell } from "@/components/CustomerShell";

const QUICK_AMOUNTS_PAISE = [
  { label: "₹500", paise: 50_000 },
  { label: "₹1,000", paise: 100_000 },
  { label: "₹2,000", paise: 200_000 },
  { label: "₹5,000", paise: 500_000 },
];

function parseRupeesToPaise(input: string): number | null {
  const trimmed = input.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const [whole, frac = ""] = trimmed.split(".");
  const rupees = Number.parseInt(whole ?? "0", 10);
  const paise = Number.parseInt(frac.padEnd(2, "0"), 10);
  const total = rupees * 100 + paise;
  return total > 0 ? total : null;
}

export default function WalletPage() {
  const [wallet, setWallet] = useState<WalletResponse | null>(null);
  const [noWallet, setNoWallet] = useState(false);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showTopUp, setShowTopUp] = useState(false);
  const [amountInr, setAmountInr] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [topUpKey, setTopUpKey] = useState<string | null>(null);
  const [toppingUp, setToppingUp] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function loadWallet() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/proxy/wallets/me", { cache: "no-store" });
      if (res.status === 404) {
        setNoWallet(true);
        setWallet(null);
      } else if (res.ok) {
        setWallet((await res.json()) as WalletResponse);
        setNoWallet(false);
      } else {
        const body = await res.json().catch(() => ({}));
        setError(body.message ?? "Failed to load wallet");
      }
    } catch {
      setError("Network error while loading wallet");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadWallet();
  }, []);

  async function handleCreate() {
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/proxy/wallets", { method: "POST" });
      if (res.ok) {
        await loadWallet();
      } else {
        const body = await res.json().catch(() => ({}));
        setError(body.message ?? "Failed to create wallet");
      }
    } catch {
      setError("Network error while creating wallet");
    } finally {
      setCreating(false);
    }
  }

  const parsedPaise = parseRupeesToPaise(amountInr);

  function handlePrepareTopUp() {
    setError(null);
    setSuccessMsg(null);
    if (parsedPaise === null) {
      setError("Enter a valid INR amount greater than zero (up to 2 decimal places).");
      return;
    }
    setTopUpKey(crypto.randomUUID());
    setConfirming(true);
  }

  async function handleConfirmTopUp() {
    if (parsedPaise === null || !topUpKey) return;
    setToppingUp(true);
    setError(null);
    try {
      const res = await fetch("/api/proxy/wallets/me/top-up", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": topUpKey,
        },
        body: JSON.stringify({ amountPaise: parsedPaise }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message ?? "Demo top-up failed");
        return;
      }
      const tx = data as TransferResponse;
      setSuccessMsg(`Added ${formatInrFromPaise(tx.amountPaise)} (Ref: ${tx.transactionReference})`);
      setShowTopUp(false);
      setConfirming(false);
      setAmountInr("");
      setTopUpKey(null);
      await loadWallet();
    } catch {
      setError("Network error. You can safely retry with the same confirmation.");
    } finally {
      setToppingUp(false);
    }
  }

  return (
    <CustomerShell>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold text-slate-900">My Wallet</h1>
          {wallet && !showTopUp && (
            <button
              type="button"
              onClick={() => {
                setShowTopUp(true);
                setSuccessMsg(null);
                setError(null);
              }}
              className="flex items-center gap-2 px-4 py-2 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800"
            >
              <PlusCircle className="w-4 h-4" />
              Add Money
            </button>
          )}
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}

        {successMsg && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {loading ? (
          <div className="h-40 bg-white border border-slate-200 rounded-xl animate-pulse" />
        ) : noWallet ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">No INR Wallet Found</h2>
              <p className="text-sm text-slate-500 mt-1">Create your INR wallet to begin.</p>
            </div>
            <button
              onClick={handleCreate}
              disabled={creating}
              className="flex items-center gap-2 px-4 py-2 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 disabled:opacity-50"
            >
              <PlusCircle className="w-4 h-4" />
              {creating ? "Creating..." : "Create INR Wallet"}
            </button>
          </div>
        ) : wallet ? (
          <>
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div>
                <div className="text-xs font-medium uppercase tracking-wider text-slate-500">Current Balance</div>
                <div className="text-3xl font-bold text-slate-900 mt-1">
                  {formatInrFromPaise(wallet.balancePaise)}
                </div>
              </div>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100 text-sm">
                <div>
                  <dt className="text-slate-500">Wallet ID</dt>
                  <dd className="font-medium text-slate-900">#{wallet.id}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Currency</dt>
                  <dd className="font-medium text-slate-900">{wallet.currency}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Created At</dt>
                  <dd className="font-medium text-slate-900">{formatDateTime(wallet.createdAt)}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Last Updated</dt>
                  <dd className="font-medium text-slate-900">{formatDateTime(wallet.updatedAt)}</dd>
                </div>
              </dl>
            </div>

            {showTopUp && (
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 max-w-lg">
                <h2 className="text-base font-semibold text-slate-900">
                  Demo Wallet Top-up (Simulated INR)
                </h2>
                {!confirming ? (
                  <>
                    <div className="flex flex-wrap gap-2">
                      {QUICK_AMOUNTS_PAISE.map((q) => (
                        <button
                          key={q.paise}
                          type="button"
                          onClick={() => setAmountInr(String(q.paise / 100))}
                          className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm hover:bg-slate-50"
                        >
                          {q.label}
                        </button>
                      ))}
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">
                        Amount (INR)
                      </label>
                      <input
                        type="text"
                        value={amountInr}
                        onChange={(e) => setAmountInr(e.target.value)}
                        placeholder="e.g. 1000.00"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      />
                    </div>
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setShowTopUp(false);
                          setAmountInr("");
                        }}
                        className="flex-1 py-2 px-4 border border-slate-300 text-slate-700 text-sm font-medium rounded-lg"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handlePrepareTopUp}
                        className="flex-1 py-2 px-4 bg-slate-900 text-white text-sm font-medium rounded-lg"
                      >
                        Continue
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="space-y-4">
                    <p className="text-sm text-slate-600">
                      Confirm adding{" "}
                      <span className="font-semibold text-slate-900">
                        {parsedPaise !== null ? formatInrFromPaise(parsedPaise) : ""}
                      </span>{" "}
                      to Wallet #{wallet.id}?
                    </p>
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => setConfirming(false)}
                        disabled={toppingUp}
                        className="flex-1 py-2 px-4 border border-slate-300 text-slate-700 text-sm font-medium rounded-lg"
                      >
                        Back
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmTopUp}
                        disabled={toppingUp}
                        className="flex-1 py-2 px-4 bg-slate-900 text-white text-sm font-medium rounded-lg disabled:opacity-50"
                      >
                        {toppingUp ? "Adding..." : "Confirm Add Money"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        ) : null}
      </div>
    </CustomerShell>
  );
}
