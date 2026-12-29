"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { formatDateTime } from "@payment-platform/shared";
import { AdminShell } from "@/components/AdminShell";

interface AdminHealthResponse {
  overallStatus: string;
  backendStatus: string;
  postgresStatus: string;
  kafkaStatus: string;
  checkedAt: string;
}

function statusBadge(status: string | undefined) {
  if (status === "UP") return "text-emerald-700";
  if (status === "DEGRADED") return "text-amber-700";
  if (status === "DOWN") return "text-red-700";
  return "text-slate-500";
}

export default function SystemHealthPage() {
  const [health, setHealth] = useState<AdminHealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadHealth() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/proxy/admin/health", { cache: "no-store" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body.message ?? "Unable to retrieve system health");
        setHealth(null);
        return;
      }
      setHealth((await res.json()) as AdminHealthResponse);
    } catch {
      setError("Network error while checking system health");
      setHealth(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadHealth();
  }, []);

  return (
    <AdminShell>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">System Health</h1>
            {health?.checkedAt && (
              <p className="text-xs text-slate-500 mt-1">
                Last checked: {formatDateTime(health.checkedAt)} (Overall: {health.overallStatus})
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => void loadHealth()}
            disabled={loading}
            className="flex items-center gap-2 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs text-slate-500 uppercase">Backend API</div>
            <div className={`text-lg font-semibold mt-1 ${statusBadge(health?.backendStatus)}`}>
              {loading ? "Checking..." : health?.backendStatus ?? "UNKNOWN"}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs text-slate-500 uppercase">PostgreSQL</div>
            <div className={`text-lg font-semibold mt-1 ${statusBadge(health?.postgresStatus)}`}>
              {loading ? "Checking..." : health?.postgresStatus ?? "UNKNOWN"}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs text-slate-500 uppercase">Kafka Broker</div>
            <div className={`text-lg font-semibold mt-1 ${statusBadge(health?.kafkaStatus)}`}>
              {loading ? "Checking..." : health?.kafkaStatus ?? "UNKNOWN"}
            </div>
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
