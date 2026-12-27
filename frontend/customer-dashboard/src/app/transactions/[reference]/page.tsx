"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  formatDateTime,
  formatInrFromPaise,
  type TransactionDetailResponse,
} from "@payment-platform/shared";
import { CustomerShell } from "@/components/CustomerShell";

export default function TransactionDetailPage() {
  const params = useParams<{ reference: string }>();
  const [detail, setDetail] = useState<TransactionDetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/proxy/transactions/${encodeURIComponent(params.reference)}`, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          setError(body.message ?? "Transaction not found");
          return;
        }
        setDetail((await res.json()) as TransactionDetailResponse);
      })
      .catch(() => setError("Failed to load transaction"))
      .finally(() => setLoading(false));
  }, [params.reference]);

  return (
    <CustomerShell>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold text-slate-900">Transaction Details</h1>
          <Link href="/transactions" className="text-sm text-slate-600 hover:text-slate-900">
            ← Back to History
          </Link>
        </div>

        {loading ? (
          <div className="h-40 bg-white border border-slate-200 rounded-xl animate-pulse" />
        ) : error ? (
          <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
            {error}
          </div>
        ) : detail ? (
          <>
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Reference</span>
                <span className="font-mono font-medium">{detail.transactionReference}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Amount</span>
                <span className="font-semibold text-lg">{formatInrFromPaise(detail.amountPaise)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Status</span>
                <span className="font-medium">{detail.status}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Source → Destination</span>
                <span className="font-medium">
                  #{detail.sourceWalletId} → #{detail.destinationWalletId}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Created</span>
                <span>{formatDateTime(detail.createdAt)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Completed</span>
                <span>{formatDateTime(detail.completedAt)}</span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 font-semibold text-sm">
                Double-Entry Ledger
              </div>
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Entry ID</th>
                    <th className="px-4 py-3">Wallet</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detail.ledgerEntries.map((entry) => (
                    <tr key={entry.id}>
                      <td className="px-4 py-3">#{entry.id}</td>
                      <td className="px-4 py-3">#{entry.walletId}</td>
                      <td className="px-4 py-3 font-medium">{entry.entryType}</td>
                      <td className="px-4 py-3">{formatInrFromPaise(entry.amountPaise)}</td>
                      <td className="px-4 py-3 text-slate-500">{formatDateTime(entry.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </div>
    </CustomerShell>
  );
}
