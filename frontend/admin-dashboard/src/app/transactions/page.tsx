"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Copy, RefreshCw, Search } from "lucide-react";
import {
  formatDateTime,
  formatInrFromPaise,
  type OutboxEventResponse,
  type PagedResponse,
  type TransactionDetailResponse,
} from "@payment-platform/shared";
import { AdminShell } from "@/components/AdminShell";
import { Drawer, EmptyState, Skeleton, StatusBadge, useToast } from "@/components/ui";

export default function AdminPaymentsPage() {
  const { toast } = useToast();
  const [page, setPage] = useState(0);
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [data, setData] = useState<PagedResponse<TransactionDetailResponse> | null>(null);
  const [outboxList, setOutboxList] = useState<OutboxEventResponse[]>([]);
  const [loading, setLoading] = useState(true);

  // Investigation Drawer
  const [selectedTx, setSelectedTx] = useState<TransactionDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), size: "15" });
      if (statusFilter) qs.set("status", statusFilter);
      const [tRes, oRes] = await Promise.all([
        fetch(`/api/proxy/admin/transactions?${qs.toString()}`, { cache: "no-store" }),
        fetch("/api/proxy/admin/outbox?page=0&size=100", { cache: "no-store" }),
      ]);
      if (tRes.ok) setData((await tRes.json()) as PagedResponse<TransactionDetailResponse>);
      if (oRes.ok) setOutboxList(((await oRes.json()) as PagedResponse<OutboxEventResponse>).content);
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredRows = useMemo(() => {
    const rows = data?.content ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (tx) =>
        tx.transactionReference.toLowerCase().includes(q) ||
        String(tx.sourceWalletId).includes(q) ||
        String(tx.destinationWalletId).includes(q)
    );
  }, [data, search]);

  async function inspectTransaction(tx: TransactionDetailResponse) {
    setSelectedTx(tx);
    setDetailLoading(true);
    try {
      const res = await fetch(
        `/api/proxy/transactions/${encodeURIComponent(tx.transactionReference)}`,
        { cache: "no-store" }
      );
      if (res.ok) setSelectedTx((await res.json()) as TransactionDetailResponse);
    } finally {
      setDetailLoading(false);
    }
  }

  const relatedOutbox = useMemo(() => {
    if (!selectedTx) return null;
    return (
      outboxList.find(
        (ev) =>
          ev.aggregateId === selectedTx.transactionReference ||
          ev.eventId === selectedTx.transactionReference
      ) ?? null
    );
  }, [selectedTx, outboxList]);

  return (
    <AdminShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Payment Investigations
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Inspect transactions, double-entry ledger legs, and related outbox events.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold hover:bg-slate-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by transaction reference or wallet ID..."
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setPage(0);
              setStatusFilter(e.target.value);
            }}
            className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
          >
            <option value="">All Statuses</option>
            <option value="COMPLETED">Completed</option>
            <option value="PENDING">Pending</option>
            <option value="FAILED">Failed</option>
          </select>
        </div>

        {/* Table */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          {loading ? (
            <div className="p-6 space-y-3">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : filteredRows.length === 0 ? (
            <EmptyState
              icon={<Search className="w-5 h-5" />}
              title="No transactions found"
              description="Try clearing your search query or changing the status filter."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Reference</th>
                    <th className="px-5 py-3">Route</th>
                    <th className="px-5 py-3 text-right">Amount</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Created</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRows.map((tx) => (
                    <tr
                      key={tx.transactionReference}
                      onClick={() => void inspectTransaction(tx)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="px-5 py-3.5 font-mono text-xs font-semibold text-slate-800">
                        {tx.transactionReference.slice(0, 18)}...
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                        <span className="font-semibold text-slate-900">#{tx.sourceWalletId}</span>
                        <ArrowRight className="w-3 h-3 inline mx-1.5 text-slate-400" />
                        <span className="font-semibold text-slate-900">#{tx.destinationWalletId}</span>
                      </td>
                      <td className="px-5 py-3.5 text-right font-bold tabular-nums text-slate-900">
                        {formatInrFromPaise(tx.amountPaise)}
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={tx.status} />
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                        {formatDateTime(tx.createdAt)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void inspectTransaction(tx);
                          }}
                          className="text-xs font-semibold text-blue-700 hover:underline"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Pagination */}
        {data && data.totalPages > 1 && (
          <div className="flex items-center justify-between text-xs text-slate-600">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0}
              className="px-3.5 py-2 border border-slate-300 rounded-xl bg-white disabled:opacity-50"
            >
              Previous
            </button>
            <span>
              Page {data.page + 1} of {data.totalPages} ({data.totalElements} total)
            </span>
            <button
              type="button"
              onClick={() => setPage((p) => p + 1)}
              disabled={data.last}
              className="px-3.5 py-2 border border-slate-300 rounded-xl bg-white disabled:opacity-50"
            >
              Next
            </button>
          </div>
        )}
      </div>

      {/* Investigation Side Drawer */}
      <Drawer
        open={selectedTx !== null}
        onClose={() => setSelectedTx(null)}
        title="Transaction Investigation"
        subtitle={selectedTx?.transactionReference}
      >
        {selectedTx && (
          <div className="space-y-6">
            <div className="p-5 rounded-2xl bg-slate-900 text-white flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-400">Transfer Amount</div>
                <div className="text-3xl font-bold tabular-nums mt-0.5">
                  {formatInrFromPaise(selectedTx.amountPaise)}
                </div>
              </div>
              <StatusBadge status={selectedTx.status} />
            </div>

            <dl className="divide-y divide-slate-100 text-sm">
              <div className="py-2.5 flex justify-between items-center gap-2">
                <dt className="text-slate-500">Reference</dt>
                <dd className="flex items-center gap-1.5 font-mono text-xs text-slate-800">
                  <span className="truncate max-w-[210px]">{selectedTx.transactionReference}</span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(selectedTx.transactionReference);
                      toast("Reference copied", "success");
                    }}
                  >
                    <Copy className="w-3.5 h-3.5 text-slate-400 hover:text-slate-900" />
                  </button>
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-500">Source Wallet</dt>
                <dd className="font-semibold">Wallet #{selectedTx.sourceWalletId}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-500">Destination Wallet</dt>
                <dd className="font-semibold">Wallet #{selectedTx.destinationWalletId}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-500">Currency</dt>
                <dd>{selectedTx.currency}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-500">Created At</dt>
                <dd className="text-xs">{formatDateTime(selectedTx.createdAt)}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-500">Completed At</dt>
                <dd className="text-xs">
                  {selectedTx.completedAt ? formatDateTime(selectedTx.completedAt) : "—"}
                </dd>
              </div>
            </dl>

            {/* Double-Entry Ledger */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Double-Entry Ledger Legs
              </h3>
              {detailLoading ? (
                <Skeleton className="h-20" />
              ) : selectedTx.ledgerEntries && selectedTx.ledgerEntries.length > 0 ? (
                <div className="space-y-2">
                  {selectedTx.ledgerEntries.map((le) => (
                    <div
                      key={le.id}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span
                          className={`font-bold ${
                            le.entryType === "CREDIT" ? "text-emerald-700" : "text-rose-700"
                          }`}
                        >
                          {le.entryType}
                        </span>
                        <span className="ml-2 text-slate-600">Wallet #{le.walletId}</span>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          Entry #{le.id} • {formatDateTime(le.createdAt)}
                        </div>
                      </div>
                      <div className="font-bold tabular-nums text-slate-900">
                        {formatInrFromPaise(le.amountPaise)}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-slate-50 text-xs text-slate-500">
                  No ledger entries returned for this transaction.
                </div>
              )}
            </div>

            {/* Related Outbox Event */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Related Outbox Event
              </h3>
              {relatedOutbox ? (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900">{relatedOutbox.eventType}</span>
                    <StatusBadge status={relatedOutbox.status} />
                  </div>
                  <div className="font-mono text-[11px] text-slate-500 break-all">
                    Event ID: {relatedOutbox.eventId}
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Retries: {relatedOutbox.retryCount}</span>
                    <span>
                      Published: {relatedOutbox.publishedAt ? formatDateTime(relatedOutbox.publishedAt) : "Pending"}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-slate-50 text-xs text-slate-500">
                  No matching outbox record found in the latest 100 events.
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>
    </AdminShell>
  );
}
