"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Copy,
  Download,
  FileText,
  Printer,
  Search,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  formatDateTime,
  formatInrFromPaise,
  type PagedResponse,
  type TransactionDetailResponse,
  type WalletResponse,
} from "@payment-platform/shared";
import { CustomerShell } from "@/components/CustomerShell";
import { Drawer, EmptyState, Skeleton, StatusBadge, useToast } from "@/components/ui";

function dateGroupLabel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((today - target) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
}

export default function PassbookPage() {
  const { toast } = useToast();
  const [wallet, setWallet] = useState<WalletResponse | null>(null);
  const [transactions, setTransactions] = useState<TransactionDetailResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);

  // Filters
  const [search, setSearch] = useState("");
  const [direction, setDirection] = useState<"ALL" | "IN" | "OUT">("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [dateFilter, setDateFilter] = useState<"ALL" | "TODAY" | "7D" | "30D">("ALL");

  // Detail drawer
  const [selectedTx, setSelectedTx] = useState<TransactionDetailResponse | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/proxy/wallets/me", { cache: "no-store" }),
      fetch("/api/proxy/transactions/me?page=0&size=100", { cache: "no-store" }),
    ])
      .then(async ([wRes, tRes]) => {
        if (wRes.ok) setWallet((await wRes.json()) as WalletResponse);
        if (tRes.ok) {
          const page = (await tRes.json()) as PagedResponse<TransactionDetailResponse>;
          setTransactions(page.content);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = Date.now();
    return transactions.filter((tx) => {
      const incoming = wallet ? tx.destinationWalletId === wallet.id : false;
      if (direction === "IN" && !incoming) return false;
      if (direction === "OUT" && incoming) return false;
      if (statusFilter !== "ALL" && tx.status !== statusFilter) return false;
      if (dateFilter !== "ALL") {
        const ts = new Date(tx.createdAt).getTime();
        const ageDays = (now - ts) / (1000 * 60 * 60 * 24);
        if (dateFilter === "TODAY" && ageDays > 1) return false;
        if (dateFilter === "7D" && ageDays > 7) return false;
        if (dateFilter === "30D" && ageDays > 30) return false;
      }
      if (q) {
        const matchRef = tx.transactionReference.toLowerCase().includes(q);
        const matchWallet =
          String(tx.sourceWalletId).includes(q) || String(tx.destinationWalletId).includes(q);
        if (!matchRef && !matchWallet) return false;
      }
      return true;
    });
  }, [transactions, wallet, search, direction, statusFilter, dateFilter]);

  const totals = useMemo(() => {
    let incoming = 0;
    let outgoing = 0;
    for (const tx of filtered) {
      if (tx.status !== "COMPLETED") continue;
      if (wallet && tx.destinationWalletId === wallet.id) incoming += tx.amountPaise;
      else if (wallet && tx.sourceWalletId === wallet.id) outgoing += tx.amountPaise;
    }
    return { incoming, outgoing, net: incoming - outgoing };
  }, [filtered, wallet]);

  const grouped = useMemo(() => {
    const map = new Map<string, TransactionDetailResponse[]>();
    for (const tx of filtered) {
      const label = dateGroupLabel(tx.createdAt);
      const list = map.get(label) ?? [];
      list.push(tx);
      map.set(label, list);
    }
    return Array.from(map.entries());
  }, [filtered]);

  async function openDetail(ref: string) {
    const base = transactions.find((t) => t.transactionReference === ref) ?? null;
    setSelectedTx(base);
    const res = await fetch(`/api/proxy/transactions/${encodeURIComponent(ref)}`, {
      cache: "no-store",
    });
    if (res.ok) setSelectedTx((await res.json()) as TransactionDetailResponse);
  }

  async function handleDownloadCsv() {
    setDownloading(true);
    try {
      const res = await fetch("/api/proxy/transactions/me/statement", { cache: "no-store" });
      if (!res.ok) {
        toast("Could not download statement.", "error");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `payresilient-statement-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast("Statement CSV downloaded!", "success");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <CustomerShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Passbook</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Complete history of incoming and outgoing simulated INR transfers.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleDownloadCsv()}
            disabled={downloading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            {downloading ? "Preparing..." : "Download CSV"}
          </button>
        </div>

        {/* Summary Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Incoming (Filtered)</div>
              <div className="text-lg font-bold text-emerald-700 tabular-nums">
                +{formatInrFromPaise(totals.incoming)}
              </div>
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <TrendingDown className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Outgoing (Filtered)</div>
              <div className="text-lg font-bold text-slate-900 tabular-nums">
                −{formatInrFromPaise(totals.outgoing)}
              </div>
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Net Flow</div>
              <div
                className={`text-lg font-bold tabular-nums ${
                  totals.net >= 0 ? "text-emerald-700" : "text-rose-700"
                }`}
              >
                {totals.net >= 0 ? "+" : ""}
                {formatInrFromPaise(totals.net)}
              </div>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by reference or wallet ID..."
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              value={direction}
              onChange={(e) => setDirection(e.target.value as "ALL" | "IN" | "OUT")}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700"
            >
              <option value="ALL">All Types</option>
              <option value="IN">Incoming Only</option>
              <option value="OUT">Outgoing Only</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700"
            >
              <option value="ALL">All Statuses</option>
              <option value="COMPLETED">Completed</option>
              <option value="PENDING">Pending</option>
              <option value="FAILED">Failed</option>
            </select>
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value as "ALL" | "TODAY" | "7D" | "30D")}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700"
            >
              <option value="ALL">All Time</option>
              <option value="TODAY">Today</option>
              <option value="7D">Last 7 Days</option>
              <option value="30D">Last 30 Days</option>
            </select>
          </div>
        </div>

        {/* Date-Grouped Transactions */}
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-16 rounded-2xl" />
            <Skeleton className="h-16 rounded-2xl" />
            <Skeleton className="h-16 rounded-2xl" />
          </div>
        ) : grouped.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/80">
            <EmptyState
              icon={<FileText className="w-5 h-5" />}
              title="No matching transactions"
              description="Try adjusting your search or filter criteria."
            />
          </div>
        ) : (
          <div className="space-y-5">
            {grouped.map(([dateLabel, items]) => (
              <div key={dateLabel} className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1">
                  {dateLabel}
                </div>
                <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100 overflow-hidden">
                  {items.map((tx) => {
                    const incoming = wallet ? tx.destinationWalletId === wallet.id : false;
                    return (
                      <button
                        key={tx.transactionReference}
                        type="button"
                        onClick={() => void openDetail(tx.transactionReference)}
                        className="w-full px-5 py-3.5 flex items-center gap-3.5 hover:bg-slate-50 transition-colors text-left"
                      >
                        <div
                          className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                            incoming
                              ? "bg-emerald-50 text-emerald-600"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {incoming ? (
                            <ArrowDownLeft className="w-4 h-4" />
                          ) : (
                            <ArrowUpRight className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {incoming
                              ? `Received from Wallet #${tx.sourceWalletId}`
                              : `Paid to Wallet #${tx.destinationWalletId}`}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2">
                            <span>{new Date(tx.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span>
                            <span className="font-mono truncate hidden sm:inline">
                              {tx.transactionReference}
                            </span>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div
                            className={`text-sm font-bold tabular-nums ${
                              incoming ? "text-emerald-600" : "text-slate-900"
                            }`}
                          >
                            {incoming ? "+" : "−"}
                            {formatInrFromPaise(tx.amountPaise)}
                          </div>
                          <div className="mt-0.5">
                            <StatusBadge status={tx.status} />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Transaction Detail & Receipt Drawer */}
      <Drawer
        open={selectedTx !== null}
        onClose={() => setSelectedTx(null)}
        title="Transaction Details"
        subtitle={selectedTx?.transactionReference}
      >
        {selectedTx && (
          <div className="space-y-5">
            <div className="text-center p-5 rounded-2xl bg-slate-50 border border-slate-100">
              <div className="text-3xl font-bold tabular-nums text-slate-900">
                {formatInrFromPaise(selectedTx.amountPaise)}
              </div>
              <div className="mt-2">
                <StatusBadge status={selectedTx.status} />
              </div>
              <div className="text-xs text-slate-500 mt-2">
                {formatDateTime(selectedTx.createdAt)}
              </div>
            </div>

            <dl className="space-y-3 text-sm">
              <div className="flex justify-between items-center gap-2">
                <dt className="text-slate-500">Reference</dt>
                <dd className="flex items-center gap-1.5 font-mono text-xs text-slate-800">
                  <span className="truncate max-w-[180px]">{selectedTx.transactionReference}</span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(selectedTx.transactionReference);
                      toast("Reference copied!", "success");
                    }}
                    aria-label="Copy reference"
                  >
                    <Copy className="w-3.5 h-3.5 text-slate-500 hover:text-slate-900" />
                  </button>
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Source Wallet</dt>
                <dd className="font-semibold">#{selectedTx.sourceWalletId}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Destination Wallet</dt>
                <dd className="font-semibold">#{selectedTx.destinationWalletId}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Currency</dt>
                <dd>{selectedTx.currency}</dd>
              </div>
              {selectedTx.completedAt && (
                <div className="flex justify-between">
                  <dt className="text-slate-500">Completed At</dt>
                  <dd className="text-xs text-slate-700">{formatDateTime(selectedTx.completedAt)}</dd>
                </div>
              )}
            </dl>

            {selectedTx.ledgerEntries && selectedTx.ledgerEntries.length > 0 && (
              <div className="pt-4 border-t border-slate-100">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Double-Entry Ledger
                </div>
                <div className="space-y-2">
                  {selectedTx.ledgerEntries.map((le) => (
                    <div
                      key={le.id}
                      className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs"
                    >
                      <div>
                        <span
                          className={`font-bold ${
                            le.entryType === "CREDIT" ? "text-emerald-700" : "text-rose-700"
                          }`}
                        >
                          {le.entryType}
                        </span>
                        <span className="text-slate-500 ml-2">Wallet #{le.walletId}</span>
                      </div>
                      <span className="font-bold tabular-nums">
                        {formatInrFromPaise(le.amountPaise)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold hover:bg-slate-50"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Receipt
              </button>
              <Link
                href={`/transactions/${encodeURIComponent(selectedTx.transactionReference)}`}
                className="flex-1 py-2.5 rounded-xl bg-slate-900 text-white text-center text-xs font-semibold"
              >
                Full Receipt
              </Link>
            </div>
          </div>
        )}
      </Drawer>
    </CustomerShell>
  );
}
