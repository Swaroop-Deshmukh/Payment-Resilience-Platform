"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Database,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  formatDateTime,
  formatInrFromPaise,
  type AdminAuditLogResponse,
  type AdminMetricsResponse,
  type ConsumerDeadLetterResponse,
  type OutboxEventResponse,
  type PagedResponse,
  type ReconciliationResponse,
  type TransactionDetailResponse,
} from "@payment-platform/shared";
import { AdminShell } from "@/components/AdminShell";
import { KpiCard, Skeleton, StatusBadge } from "@/components/ui";

interface HealthResponse {
  overallStatus: string;
  backendStatus: string;
  postgresStatus: string;
  kafkaStatus: string;
  checkedAt?: string;
}

const PIE_COLORS = ["#10B981", "#EF4444", "#F59E0B"];
const OUTBOX_COLORS: Record<string, string> = {
  PUBLISHED: "#10B981",
  PENDING: "#F59E0B",
  PROCESSING: "#3B82F6",
  DEAD_LETTER: "#EF4444",
};

export default function AdminOverviewPage() {
  const [metrics, setMetrics] = useState<AdminMetricsResponse | null>(null);
  const [recon, setRecon] = useState<ReconciliationResponse | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [txs, setTxs] = useState<TransactionDetailResponse[]>([]);
  const [outbox, setOutbox] = useState<OutboxEventResponse[]>([]);
  const [dlqCount, setDlqCount] = useState<number>(0);
  const [audits, setAudits] = useState<AdminAuditLogResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadAll = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [mRes, rRes, hRes, tRes, oRes, dRes, aRes] = await Promise.all([
        fetch("/api/proxy/admin/metrics", { cache: "no-store" }),
        fetch("/api/proxy/admin/reconciliation", { cache: "no-store" }),
        fetch("/api/proxy/admin/health", { cache: "no-store" }),
        fetch("/api/proxy/admin/transactions?page=0&size=50", { cache: "no-store" }),
        fetch("/api/proxy/admin/outbox?page=0&size=100", { cache: "no-store" }),
        fetch("/api/proxy/admin/recovery/consumer-dead-letters?page=0&size=1", { cache: "no-store" }),
        fetch("/api/proxy/admin/audit-logs?page=0&size=6", { cache: "no-store" }),
      ]);
      if (mRes.ok) setMetrics((await mRes.json()) as AdminMetricsResponse);
      if (rRes.ok) setRecon((await rRes.json()) as ReconciliationResponse);
      if (hRes.ok) setHealth((await hRes.json()) as HealthResponse);
      else setHealth({ overallStatus: "UNAVAILABLE", backendStatus: "UNAVAILABLE", postgresStatus: "UNKNOWN", kafkaStatus: "UNKNOWN" });
      if (tRes.ok) setTxs(((await tRes.json()) as PagedResponse<TransactionDetailResponse>).content);
      if (oRes.ok) setOutbox(((await oRes.json()) as PagedResponse<OutboxEventResponse>).content);
      if (dRes.ok) setDlqCount(((await dRes.json()) as PagedResponse<ConsumerDeadLetterResponse>).totalElements);
      if (aRes.ok) setAudits(((await aRes.json()) as PagedResponse<AdminAuditLogResponse>).content);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  const successRate = useMemo(() => {
    if (!metrics) return "—";
    const total = metrics.completedCount + metrics.failedCount;
    if (total === 0) return "100%";
    return `${((metrics.completedCount / total) * 100).toFixed(1)}%`;
  }, [metrics]);

  const volumeByDay = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of txs) {
      if (tx.status !== "COMPLETED") continue;
      const day = new Date(tx.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
      map.set(day, (map.get(day) ?? 0) + tx.amountPaise / 100);
    }
    return Array.from(map.entries()).map(([day, volumeInr]) => ({ day, volumeInr })).reverse();
  }, [txs]);

  const statusChart = useMemo(() => {
    if (!metrics) return [];
    const items = [
      { name: "Completed", value: metrics.completedCount },
      { name: "Failed", value: metrics.failedCount },
    ];
    return items.filter((i) => i.value > 0);
  }, [metrics]);

  const outboxDist = useMemo(() => {
    const counts: Record<string, number> = {
      PUBLISHED: 0,
      PENDING: 0,
      PROCESSING: 0,
      DEAD_LETTER: 0,
    };
    for (const ev of outbox) {
      counts[ev.status] = (counts[ev.status] ?? 0) + 1;
    }
    return Object.entries(counts).map(([status, count]) => ({ status, count }));
  }, [outbox]);

  const failedTxs = useMemo(() => txs.filter((t) => t.status === "FAILED").slice(0, 5), [txs]);
  const mismatchCount = (recon?.mismatchedWalletsCount ?? 0) + (recon?.invalidCompletedTransactionsCount ?? 0);

  if (loading) {
    return (
      <AdminShell>
        <div className="space-y-5">
          <Skeleton className="h-10 w-64" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[...Array(8)].map((_, i) => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Skeleton className="h-64 lg:col-span-2" />
            <Skeleton className="h-64" />
          </div>
        </div>
      </AdminShell>
    );
  }

  return (
    <AdminShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Operations Overview</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Real-time metrics, payment health, outbox status, and reconciliation integrity.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAll(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-300 text-xs font-semibold hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh Data
          </button>
        </div>

        {/* Reconciliation Alert Banner */}
        {recon && mismatchCount > 0 && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-bold text-amber-900">
                  Reconciliation Alert: {recon.mismatchedWalletsCount} mismatched wallet(s),{" "}
                  {recon.invalidCompletedTransactionsCount} invalid transaction(s)
                </div>
                <p className="text-xs text-amber-800/90 mt-0.5">
                  Total debits ({formatInrFromPaise(recon.totalDebitsPaise)}) vs credits (
                  {formatInrFromPaise(recon.totalCreditsPaise)}). Inspect the Resilience tab for root-cause details.
                </p>
              </div>
            </div>
            <Link
              href="/recovery?tab=reconciliation"
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold whitespace-nowrap text-center"
            >
              Investigate
            </Link>
          </div>
        )}

        {/* Primary KPI Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <KpiCard
            tone="navy"
            label="Transaction Volume"
            value={metrics ? formatInrFromPaise(metrics.totalVolumePaise) : "—"}
            subtext="Completed transfers"
            icon={<TrendingUp className="w-4 h-4" />}
          />
          <KpiCard
            label="Total Customers"
            value={metrics?.totalUsers ?? "—"}
            subtext={`${metrics?.totalWallets ?? 0} active wallets`}
            icon={<Users className="w-4 h-4" />}
          />
          <KpiCard
            label="Completed Payments"
            value={metrics?.completedCount ?? "—"}
            subtext={`Success rate: ${successRate}`}
            tone="success"
            icon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />}
          />
          <KpiCard
            label="Failed Payments"
            value={metrics?.failedCount ?? "—"}
            subtext="Click Payments to inspect"
            tone={metrics && metrics.failedCount > 0 ? "danger" : "default"}
            icon={<ArrowLeftRight className="w-4 h-4" />}
          />
          <KpiCard
            label="Total Wallets"
            value={metrics?.totalWallets ?? "—"}
            subtext="INR simulated wallets"
            icon={<Wallet className="w-4 h-4" />}
          />
          <KpiCard
            label="Pending Outbox"
            value={metrics?.pendingOutboxCount ?? "—"}
            subtext="Awaiting Kafka publish"
            tone={metrics && metrics.pendingOutboxCount > 0 ? "warning" : "default"}
            icon={<Activity className="w-4 h-4" />}
          />
          <KpiCard
            label="Dead Letters (DLQ)"
            value={dlqCount}
            subtext="Consumer failures"
            tone={dlqCount > 0 ? "danger" : "default"}
            icon={<ShieldAlert className="w-4 h-4" />}
          />
          <KpiCard
            label="Recon Mismatches"
            value={mismatchCount}
            subtext={recon?.ledgerBalanced ? "Ledger balanced" : "Action required"}
            tone={mismatchCount > 0 ? "warning" : "success"}
            icon={<Database className="w-4 h-4" />}
          />
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Volume Over Time */}
          <section className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5">
            <div className="mb-4">
              <h2 className="text-sm font-bold text-slate-900">Transaction Volume Over Time (₹)</h2>
              <p className="text-xs text-slate-500">Completed payment volume grouped by day</p>
            </div>
            <div className="h-60">
              {volumeByDay.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-500">
                  No completed transactions yet.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={volumeByDay}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#64748B" }} />
                    <YAxis tick={{ fontSize: 11, fill: "#64748B" }} />
                    <Tooltip
                      formatter={(val: number) => [`₹${val.toLocaleString("en-IN")}`, "Volume"]}
                      contentStyle={{ borderRadius: 12, border: "1px solid #E2E8F0", fontSize: 12 }}
                    />
                    <Bar dataKey="volumeInr" fill="#2563EB" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </section>

          {/* Success vs Failure */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="mb-4">
              <h2 className="text-sm font-bold text-slate-900">Success vs Failure</h2>
              <p className="text-xs text-slate-500">Overall payment outcome ratio</p>
            </div>
            <div className="h-48">
              {statusChart.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-500">
                  No data available.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusChart}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={76}
                      paddingAngle={3}
                    >
                      {statusChart.map((_, i) => (
                        <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: 12, fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
            <div className="flex justify-center gap-4 text-xs mt-2">
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                Completed ({metrics?.completedCount ?? 0})
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                Failed ({metrics?.failedCount ?? 0})
              </span>
            </div>
          </section>
        </div>

        {/* Outbox Distribution + System Health */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <section className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Outbox Event Distribution</h2>
                <p className="text-xs text-slate-500">Latest 100 transactional outbox records</p>
              </div>
              <Link href="/recovery" className="text-xs font-semibold text-blue-700 hover:underline">
                Open Resilience →
              </Link>
            </div>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={outboxDist} layout="vertical" margin={{ left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: "#64748B" }} />
                  <YAxis dataKey="status" type="category" tick={{ fontSize: 11, fill: "#334155" }} width={95} />
                  <Tooltip contentStyle={{ borderRadius: 12, fontSize: 12 }} />
                  <Bar dataKey="count" radius={[0, 6, 6, 0]}>
                    {outboxDist.map((entry) => (
                      <Cell key={entry.status} fill={OUTBOX_COLORS[entry.status] ?? "#64748B"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">System Health</h2>
              <Link href="/recovery?tab=health" className="text-xs font-semibold text-blue-700 hover:underline">
                Details →
              </Link>
            </div>
            {[
              { label: "Spring Boot API", status: health?.backendStatus ?? "UNKNOWN" },
              { label: "PostgreSQL DB", status: health?.postgresStatus ?? "UNKNOWN" },
              { label: "Kafka Broker", status: health?.kafkaStatus ?? "UNKNOWN" },
            ].map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100"
              >
                <span className="text-xs font-semibold text-slate-800">{item.label}</span>
                <StatusBadge status={item.status} />
              </div>
            ))}
            {health?.checkedAt && (
              <div className="text-[11px] text-slate-400 pt-1">
                Last checked {formatDateTime(health.checkedAt)}
              </div>
            )}
          </section>
        </div>

        {/* Bottom Lists: Recent Failed Transactions & Latest Recovery Actions */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Recent Failed Transactions</h2>
              <Link href="/transactions" className="text-xs font-semibold text-blue-700 hover:underline">
                View all
              </Link>
            </div>
            {failedTxs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No failed transactions recorded.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {failedTxs.map((tx) => (
                  <div key={tx.transactionReference} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-mono font-semibold text-slate-900 truncate">
                        {tx.transactionReference}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Wallet #{tx.sourceWalletId} → #{tx.destinationWalletId} • {formatDateTime(tx.createdAt)}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-bold tabular-nums">{formatInrFromPaise(tx.amountPaise)}</div>
                      <StatusBadge status={tx.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Latest Admin Actions</h2>
              <Link href="/audit-logs" className="text-xs font-semibold text-blue-700 hover:underline">
                Reports
              </Link>
            </div>
            {audits.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No recent admin actions logged.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {audits.map((a) => (
                  <div key={a.id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">{a.action}</div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {a.adminEmail} • {a.targetResource}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <StatusBadge status={a.result} />
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {formatDateTime(a.createdAt)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </AdminShell>
  );
}
