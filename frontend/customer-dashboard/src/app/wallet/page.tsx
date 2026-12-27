"use client";

import { useEffect, useState } from "react";
import { PlusCircle } from "lucide-react";
import { formatDateTime, formatInrFromPaise, type WalletResponse } from "@payment-platform/shared";
import { CustomerShell } from "@/components/CustomerShell";

export default function WalletPage() {
  const [wallet, setWallet] = useState<WalletResponse | null>(null);
  const [noWallet, setNoWallet] = useState(false);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  async function loadWallet() {
    setLoading(true);
    try {
      const res = await fetch("/api/proxy/wallets/me", { cache: "no-store" });
      if (res.status === 404) {
        setNoWallet(true);
        setWallet(null);
      } else if (res.ok) {
        setWallet((await res.json()) as WalletResponse);
        setNoWallet(false);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadWallet();
  }, []);

  async function handleCreate() {
    setCreating(true);
    try {
      const res = await fetch("/api/proxy/wallets", { method: "POST" });
      if (res.ok) {
        await loadWallet();
      }
    } finally {
      setCreating(false);
    }
  }

  return (
    <CustomerShell>
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold text-slate-900">My Wallet</h1>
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
        ) : null}
      </div>
    </CustomerShell>
  );
}
