"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ClipboardList, Download, RefreshCw, Search } from "lucide-react";
import {
  formatDateTime,
  formatInrFromPaise,
  type AdminAuditLogResponse,
  type PagedResponse,
  type TransactionDetailResponse,
} from "@payment-platform/shared";
import { AdminShell } from "@/components/AdminShell";
import { EmptyState, Skeleton, StatusBadge, useToast } from "@/components/ui";

type ReportTab = "audit" | "recovery" | "transactions";

export default function AdminReportsPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState<ReportTab>("audit");
  const [audits, setAudits] = useState<AdminAuditLogResponse[]>([]);
  const [txs, setTxs] = useState<TransactionDetailResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [aRes, tRes] = await Promise.all([
        fetch("/api/proxy/admin/audit-logs?page=0&size=100", { cache: "no-store" }),
        fetch("/api/proxy/admin/transactions?page=0&size=100", { cache: "no-store" }),
      ]);
      if (aRes.ok) setAudits(((await aRes.json()) as PagedResponse<AdminAuditLogResponse>).content);
      if (tRes.ok) setTxs(((await tRes.json()) as PagedResponse<TransactionDetailResponse>).content);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const recoveryAudits = useMemo(
    () =>
      audits.filter((a) => {
        const act = a.action.toLowerCase();
        return (
          act.includes("retry") ||
          act.includes("replay") ||
          act.includes("reconcil") ||
          act.includes("outbox") ||
          act.includes("dlq")
        );
      }),
    [audits]
  );

  const displayedAudits = useMemo(() => {
    const base = tab === "recovery" ? recoveryAudits : audits;
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (a) =>
        a.action.toLowerCase().includes(q) ||
        a.adminEmail.toLowerCase().includes(q) ||
        a.targetResource.toLowerCase().includes(q) ||
        a.details.toLowerCase().includes(q)
    );
  }, [tab, audits, recoveryAudits, search]);

  const displayedTxs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return txs.filter((tx) => {
      if (statusFilter !== "ALL" && tx.status !== statusFilter) return false;
      if (q) {
        return (
          tx.transactionReference.toLowerCase().includes(q) ||
          String(tx.sourceWalletId).includes(q) ||
          String(tx.destinationWalletId).includes(q)
        );
      }
      return true;
    });
  }, [txs, search, statusFilter]);

  function exportCsv() {
    let csv = "";
    let filename = "";
    if (tab === "transactions") {
      csv = [
        ["Reference", "SourceWallet", "DestinationWallet", "AmountPaise", "AmountINR", "Status", "CreatedAt"].join(","),
        ...displayedTxs.map((t) =>
          [
            t.transactionReference,
            t.sourceWalletId,
            t.destinationWalletId,
            t.amountPaise,
            (t.amountPaise / 100).toFixed(2),
            t.status,
            t.createdAt,
          ].join(",")
        ),
      ].join("\n");
      filename = `admin-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    } else {
      csv = [
        ["ID", "AdminEmail", "Action", "TargetResource", "Result", "Details", "CreatedAt"].join(","),
        ...displayedAudits.map((a) =>
          [
            a.id,
            JSON.stringify(a.adminEmail),
            JSON.stringify(a.action),
            JSON.stringify(a.targetResource),
            a.result,
            JSON.stringify(a.details ?? ""),
            a.createdAt,
          ].join(",")
        ),
      ].join("\n");
      filename = `admin-${tab}-report-${new Date().toISOString().slice(0, 10)}.csv`;
    }
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast(`Exported ${filename}`, "success");
  }

  return (
    <AdminShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Reports & Audit History
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Immutable admin action logs, recovery activity, and exportable transaction reports.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold hover:bg-slate-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-slate-200 overflow-x-auto">
          {(
            [
              ["audit", `Audit History (${audits.length})`],
              ["recovery", `Recovery Activity (${recoveryAudits.length})`],
              ["transactions", `Transaction Report (${txs.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-4 py-2.5 text-sm font-semibold border-b-2 whitespace-nowrap transition-colors ${
                tab === key
                  ? "border-blue-600 text-blue-700"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Search & Filter */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                tab === "transactions"
                  ? "Search by reference or wallet ID..."
                  : "Search by admin, action, or target resource..."
              }
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
            />
          </div>
          {tab === "transactions" && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
            >
              <option value="ALL">All Statuses</option>
              <option value="COMPLETED">Completed</option>
              <option value="PENDING">Pending</option>
              <option value="FAILED">Failed</option>
            </select>
          )}
        </div>

        {/* Content */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          {loading ? (
            <div className="p-6 space-y-2">
              <Skeleton className="h-10" />
              <Skeleton className="h-10" />
            </div>
          ) : tab === "transactions" ? (
            displayedTxs.length === 0 ? (
              <EmptyState
                icon={<ClipboardList className="w-5 h-5" />}
                title="No transactions match"
                description="Adjust your search or status filter."
              />
            ) : (
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Reference</th>
                    <th className="px-5 py-3">Wallets</th>
                    <th className="px-5 py-3 text-right">Amount</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {displayedTxs.map((tx) => (
                    <tr key={tx.transactionReference} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-mono text-xs font-semibold">{tx.transactionReference}</td>
                      <td className="px-5 py-3 text-xs">#{tx.sourceWalletId} → #{tx.destinationWalletId}</td>
                      <td className="px-5 py-3 text-right font-bold tabular-nums">{formatInrFromPaise(tx.amountPaise)}</td>
                      <td className="px-5 py-3"><StatusBadge status={tx.status} /></td>
                      <td className="px-5 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDateTime(tx.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          ) : displayedAudits.length === 0 ? (
            <EmptyState
              icon={<ClipboardList className="w-5 h-5" />}
              title="No audit logs found"
              description="Administrative actions and recovery events will appear here."
            />
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Action</th>
                  <th className="px-5 py-3">Admin</th>
                  <th className="px-5 py-3">Target</th>
                  <th className="px-5 py-3">Result</th>
                  <th className="px-5 py-3">Details</th>
                  <th className="px-5 py-3">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayedAudits.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 text-xs font-bold text-slate-900">{a.action}</td>
                    <td className="px-5 py-3 text-xs text-slate-600">{a.adminEmail}</td>
                    <td className="px-5 py-3 font-mono text-xs text-slate-600">{a.targetResource}</td>
                    <td className="px-5 py-3"><StatusBadge status={a.result} /></td>
                    <td className="px-5 py-3 text-xs text-slate-600 max-w-xs truncate">{a.details}</td>
                    <td className="px-5 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDateTime(a.createdAt)}</td>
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
