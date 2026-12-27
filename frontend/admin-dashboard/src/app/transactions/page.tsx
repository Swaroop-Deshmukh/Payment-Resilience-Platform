"use client";

import { useEffect, useState } from "react";
import {
  formatDateTime,
  formatInrFromPaise,
  type PagedResponse,
  type TransferResponse,
} from "@payment-platform/shared";
import { AdminShell } from "@/components/AdminShell";

export default function AdminTransactionsPage() {
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<PagedResponse<TransferResponse> | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), size: "15" });
    if (statusFilter) params.set("status", statusFilter);

    fetch(`/api/proxy/admin/transactions?${params.toString()}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((d: PagedResponse<TransferResponse> | null) => setData(d))
      .finally(() => setLoading(false));
  }, [statusFilter, page]);

  return (
    <AdminShell>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold text-slate-900">Transactions</h1>
          <select
            value={statusFilter}
            onChange={(e) => {
              setPage(0);
              setStatusFilter(e.target.value);
            }}
            className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
          >
            <option value="">All Statuses</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="PENDING">PENDING</option>
            <option value="FAILED">FAILED</option>
          </select>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading transactions...</div>
          ) : !data || data.content.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No transactions found.</div>
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Source → Dest</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.content.map((tx) => (
                  <tr key={tx.transactionReference}>
                    <td className="px-4 py-3 font-mono text-xs">{tx.transactionReference}</td>
                    <td className="px-4 py-3">#{tx.sourceWalletId} → #{tx.destinationWalletId}</td>
                    <td className="px-4 py-3 font-semibold">{formatInrFromPaise(tx.amountPaise)}</td>
                    <td className="px-4 py-3">{tx.status}</td>
                    <td className="px-4 py-3 text-slate-500">{formatDateTime(tx.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </AdminShell>
  );
}
