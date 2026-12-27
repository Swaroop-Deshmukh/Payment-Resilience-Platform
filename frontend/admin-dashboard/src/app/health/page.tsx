"use client";

import { useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";

interface HealthResponse {
  status: string;
  service: string;
}

export default function SystemHealthPage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/proxy/health", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((d: HealthResponse | null) => setHealth(d))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AdminShell>
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold text-slate-900">System Health</h1>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs text-slate-500 uppercase">Backend API</div>
            <div className="text-lg font-semibold mt-1">
              {loading ? "Checking..." : health?.status ?? "UNAVAILABLE"}
            </div>
            {health?.service && (
              <div className="text-xs text-slate-500 mt-1">{health.service}</div>
            )}
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs text-slate-500 uppercase">PostgreSQL</div>
            <div className="text-lg font-semibold text-slate-500 mt-1">Unavailable</div>
            <div className="text-xs text-slate-400 mt-1">Not exposed by /api/health</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs text-slate-500 uppercase">Kafka Broker</div>
            <div className="text-lg font-semibold text-slate-500 mt-1">Unavailable</div>
            <div className="text-xs text-slate-400 mt-1">Not exposed by /api/health</div>
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
