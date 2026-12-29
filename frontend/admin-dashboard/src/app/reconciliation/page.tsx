"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, AlertTriangle } from "lucide-react";
import { formatInrFromPaise, type ReconciliationResponse } from "@payment-platform/shared";
import { AdminShell } from "@/components/AdminShell";

export default function ReconciliationPage() {
  const [data, setData] = useState<ReconciliationResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/proxy/admin/reconciliation", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((d: ReconciliationResponse | null) => setData(d))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AdminShell>
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold text-slate-900">Ledger Reconciliation</h1>

        {loading ? (
          <div className="h-40 bg-white border border-slate-200 rounded-xl animate-pulse" />
        ) : data ? (
          <div className="space-y-4">
            <div
              className={`p-4 rounded-xl border flex items-center gap-3 ${
                data.ledgerBalanced &&
                data.mismatchedWalletsCount === 0 &&
                data.invalidCompletedTransactionsCount === 0
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-amber-50 border-amber-200 text-amber-800"
              }`}
            >
              {data.ledgerBalanced &&
              data.mismatchedWalletsCount === 0 &&
              data.invalidCompletedTransactionsCount === 0 ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : (
                <AlertTriangle className="w-5 h-5" />
              )}
              <span className="text-sm font-medium">
                {data.ledgerBalanced &&
                data.mismatchedWalletsCount === 0 &&
                data.invalidCompletedTransactionsCount === 0
                  ? "BALANCED — Double-entry ledger and all wallet balances match"
                  : `MISMATCH_DETECTED — ${data.mismatchedWalletsCount} mismatched wallet(s), ${data.invalidCompletedTransactionsCount} invalid transaction(s)`}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="text-xs text-slate-500 uppercase">Total Debits</div>
                <div className="text-xl font-bold mt-1">{formatInrFromPaise(data.totalDebitsPaise)}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="text-xs text-slate-500 uppercase">Total Credits</div>
                <div className="text-xl font-bold mt-1">{formatInrFromPaise(data.totalCreditsPaise)}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="text-xs text-slate-500 uppercase">Mismatched Wallets</div>
                <div className="text-xl font-bold mt-1">
                  {data.mismatchedWalletsCount} / {data.totalWalletsChecked}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="text-xs text-slate-500 uppercase">Invalid Completed Txs</div>
                <div className="text-xl font-bold mt-1">
                  {data.invalidCompletedTransactionsCount} / {data.totalCompletedTransactionsChecked}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-6 bg-white border border-slate-200 rounded-xl text-sm text-slate-500">
            Unable to load reconciliation report.
          </div>
        )}
      </div>
    </AdminShell>
  );
}
