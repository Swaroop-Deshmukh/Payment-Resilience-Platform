"use client";

import { useEffect, useState } from "react";
import {
  formatDateTime,
  type OutboxEventResponse,
  type PagedResponse,
} from "@payment-platform/shared";
import { AdminShell } from "@/components/AdminShell";

export default function OutboxPage() {
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<PagedResponse<OutboxEventResponse> | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), size: "15" });
    if (statusFilter) params.set("status", statusFilter);

    fetch(`/api/proxy/admin/outbox?${params.toString()}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((d: PagedResponse<OutboxEventResponse> | null) => setData(d))
      .finally(() => setLoading(false));
  }, [statusFilter, page]);

  return (
    <AdminShell>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold text-slate-900">Outbox Events</h1>
          <select
            value={statusFilter}
            onChange={(e) => {
              setPage(0);
              setStatusFilter(e.target.value);
            }}
            className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
          >
            <option value="">All Statuses</option>
            <option value="PENDING">PENDING</option>
            <option value="PROCESSING">PROCESSING</option>
            <option value="PUBLISHED">PUBLISHED</option>
          </select>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading outbox events...</div>
          ) : !data || data.content.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No outbox events found.</div>
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Event ID</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Aggregate</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Retries</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3">Published</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.content.map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-3 font-mono text-xs">{e.eventId}</td>
                    <td className="px-4 py-3">{e.eventType}</td>
                    <td className="px-4 py-3 font-mono text-xs">{e.aggregateId}</td>
                    <td className="px-4 py-3">{e.status}</td>
                    <td className="px-4 py-3">{e.retryCount}</td>
                    <td className="px-4 py-3 text-slate-500">{formatDateTime(e.createdAt)}</td>
                    <td className="px-4 py-3 text-slate-500">{formatDateTime(e.publishedAt)}</td>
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
