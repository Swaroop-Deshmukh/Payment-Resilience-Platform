"use client";

import { useEffect, useState } from "react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatInrFromPaise, type AdminMetricsResponse } from "@payment-platform/shared";
import { AdminShell } from "@/components/AdminShell";

export default function OverviewPage() {
  const [metrics, setMetrics] = useState<AdminMetricsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/proxy/admin/metrics", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: AdminMetricsResponse | null) => setMetrics(data))
      .finally(() => setLoading(false));
  }, []);

  const chartData = metrics
    ? [
        { name: "Completed", count: metrics.completedCount },
        { name: "Failed", count: metrics.failedCount },
        { name: "Pending Outbox", count: metrics.pendingOutboxCount },
      ]
    : [];

  return (
    <AdminShell>
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold text-slate-900">Operations Overview</h1>

        {loading ? (
          <div className="h-40 bg-white border border-slate-200 rounded-xl animate-pulse" />
        ) : metrics ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="text-xs text-slate-500 uppercase">Total Volume</div>
                <div className="text-2xl font-bold mt-1">{formatInrFromPaise(metrics.totalVolumePaise)}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="text-xs text-slate-500 uppercase">Total Users</div>
                <div className="text-2xl font-bold mt-1">{metrics.totalUsers}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="text-xs text-slate-500 uppercase">Total Wallets</div>
                <div className="text-2xl font-bold mt-1">{metrics.totalWallets}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="text-xs text-slate-500 uppercase">Completed Transfers</div>
                <div className="text-2xl font-bold text-emerald-700 mt-1">{metrics.completedCount}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="text-xs text-slate-500 uppercase">Failed Transfers</div>
                <div className="text-2xl font-bold text-red-700 mt-1">{metrics.failedCount}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="text-xs text-slate-500 uppercase">Pending Outbox</div>
                <div className="text-2xl font-bold text-amber-700 mt-1">{metrics.pendingOutboxCount}</div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h2 className="text-base font-semibold mb-4">Transaction &amp; Outbox Counts</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <XAxis dataKey="name" />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#0f172a" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </>
        ) : (
          <div className="p-6 bg-white border border-slate-200 rounded-xl text-sm text-slate-500">
            Unable to load metrics.
          </div>
        )}
      </div>
    </AdminShell>
  );
}
