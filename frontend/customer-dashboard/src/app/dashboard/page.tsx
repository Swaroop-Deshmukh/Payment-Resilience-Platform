"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, PlusCircle } from "lucide-react";
import {
  formatDateTime,
  formatInrFromPaise,
  type PagedResponse,
  type TransferResponse,
  type WalletResponse,
} from "@payment-platform/shared";
import { CustomerShell } from "@/components/CustomerShell";

export default function DashboardPage() {
  const [wallet, setWallet] = useState<WalletResponse | null>(null);
  const [noWallet, setNoWallet] = useState(false);
  const [transactions, setTransactions] = useState<TransferResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  async function loadData() {
    setLoading(true);
    try {
      const [wRes, tRes] = await Promise.all([
        fetch("/api/proxy/wallets/me", { cache: "no-store" }),
        fetch("/api/proxy/transactions/me?page=0&size=5", { cache: "no-store" }),
      ]);
      if (wRes.status === 404) {
        setNoWallet(true);
        setWallet(null);
      } else if (wRes.ok) {
        setWallet((await wRes.json()) as WalletResponse);
        setNoWallet(false);
      }
      if (tRes.ok) {
        const page = (await tRes.json()) as PagedResponse<TransferResponse>;
        setTransactions(page.content);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  async function handleCreateWallet() {
    setCreating(true);
    try {
      const res = await fetch("/api/proxy/wallets", { method: "POST" });
      if (res.ok) {
        await loadData();
      }
    } finally {
      setCreating(false);
    }
  }

  return (
    <CustomerShell>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold text-slate-900">Dashboard</h1>
          {wallet && (
            <Link
              href="/transfer"
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-lg transition-colors"
            >
              Send Money
            </Link>
          )}
        </div>

        {loading ? (
          <div className="h-32 bg-white border border-slate-200 rounded-xl animate-pulse" />
        ) : noWallet ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">No INR Wallet Yet</h2>
              <p className="text-sm text-slate-500 mt-1">
                Create your INR wallet to start sending and receiving payments.
              </p>
            </div>
            <button
              onClick={handleCreateWallet}
              disabled={creating}
              className="flex items-center gap-2 px-4 py-2 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 disabled:opacity-50"
            >
              <PlusCircle className="w-4 h-4" />
              {creating ? "Creating..." : "Create INR Wallet"}
            </button>
          </div>
        ) : wallet ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Available Balance (Wallet #{wallet.id})
            </div>
            <div className="text-3xl font-bold text-slate-900 mt-2">
              {formatInrFromPaise(wallet.balancePaise)}
            </div>
            <div className="text-xs text-slate-500 mt-1">Currency: {wallet.currency}</div>
          </div>
        ) : null}

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Recent Transactions</h2>
            <Link href="/transactions" className="text-xs font-medium text-slate-600 hover:text-slate-900">
              View all
            </Link>
          </div>
          {transactions.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No transactions yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {transactions.map((tx) => {
                const isOutgoing = wallet ? tx.sourceWalletId === wallet.id : false;
                return (
                  <Link
                    key={tx.transactionReference}
                    href={`/transactions/${tx.transactionReference}`}
                    className="px-6 py-4 flex items-center justify-between hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`p-2 rounded-full ${
                          isOutgoing ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {isOutgoing ? (
                          <ArrowUpRight className="w-4 h-4" />
                        ) : (
                          <ArrowDownLeft className="w-4 h-4" />
                        )}
                      </div>
                      <div>
                        <div className="text-sm font-medium text-slate-900">
                          {isOutgoing
                            ? `To Wallet #${tx.destinationWalletId}`
                            : `From Wallet #${tx.sourceWalletId}`}
                        </div>
                        <div className="text-xs text-slate-500">{formatDateTime(tx.createdAt)}</div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div
                        className={`text-sm font-semibold ${
                          isOutgoing ? "text-slate-900" : "text-emerald-700"
                        }`}
                      >
                        {isOutgoing ? "-" : "+"}
                        {formatInrFromPaise(tx.amountPaise)}
                      </div>
                      <div className="text-xs text-slate-500">{tx.status}</div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </CustomerShell>
  );
}
