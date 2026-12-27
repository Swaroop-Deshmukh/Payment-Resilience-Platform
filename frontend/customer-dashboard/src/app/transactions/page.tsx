"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  formatDateTime,
  formatInrFromPaise,
  type PagedResponse,
  type TransferResponse,
  type WalletResponse,
} from "@payment-platform/shared";
import { CustomerShell } from "@/components/CustomerShell";

export default function TransactionsPage() {
  const [wallet, setWallet] = useState<WalletResponse | null>(null);
  const [data, setData] = useState<PagedResponse<TransferResponse> | null>(null);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      fetch("/api/proxy/wallets/me", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch(`/api/proxy/transactions/me?page=${page}&size=10`, { cache: "no-store" }).then((r) =>
        r.ok ? r.json() : null
      ),
    ])
      .then(([w, txPage]) => {
        setWallet(w as WalletResponse | null);
        setData(txPage as PagedResponse<TransferResponse> | null);
      })
      .finally(() => setLoading(false));
  }, [page]);

  return (
    <CustomerShell>
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold text-slate-900">Transaction History</h1>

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
                  <th className="px-4 py-3">Direction</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.content.map((tx) => {
                  const isOutgoing = wallet ? tx.sourceWalletId === wallet.id : false;
                  return (
                    <tr key={tx.transactionReference} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs">
                        <Link
                          href={`/transactions/${tx.transactionReference}`}
                          className="text-slate-900 hover:underline"
                        >
                          {tx.transactionReference}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        {isOutgoing
                          ? `Outgoing → #${tx.destinationWalletId}`
                          : `Incoming ← #${tx.sourceWalletId}`}
                      </td>
                      <td className="px-4 py-3 font-semibold">
                        {isOutgoing ? "-" : "+"}
                        {formatInrFromPaise(tx.amountPaise)}
                      </td>
                      <td className="px-4 py-3">{tx.status}</td>
                      <td className="px-4 py-3 text-slate-500">{formatDateTime(tx.createdAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {data && data.totalPages > 1 && (
          <div className="flex items-center justify-between text-sm">
            <button
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0}
              className="px-3 py-1.5 border border-slate-300 rounded-lg disabled:opacity-50"
            >
              Previous
            </button>
            <span className="text-slate-600">
              Page {data.page + 1} of {data.totalPages}
            </span>
            <button
              onClick={() => setPage((p) => p + 1)}
              disabled={data.last}
              className="px-3 py-1.5 border border-slate-300 rounded-lg disabled:opacity-50"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </CustomerShell>
  );
}
