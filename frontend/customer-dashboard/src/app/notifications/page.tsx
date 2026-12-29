"use client";

import { useCallback, useEffect, useState } from "react";
import { Check } from "lucide-react";
import {
  formatDateTime,
  type NotificationResponse,
  type PagedResponse,
} from "@payment-platform/shared";
import { CustomerShell } from "@/components/CustomerShell";

export default function NotificationsPage() {
  const [data, setData] = useState<PagedResponse<NotificationResponse> | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/proxy/notifications?page=0&size=20", { cache: "no-store" });
      if (res.ok) setData((await res.json()) as PagedResponse<NotificationResponse>);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function markRead(id: number) {
    const res = await fetch(`/api/proxy/notifications/${id}/read`, { method: "POST" });
    if (res.ok) await load();
  }

  return (
    <CustomerShell>
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold text-slate-900">Notifications</h1>
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading notifications...</div>
          ) : !data || data.content.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No notifications yet.</div>
          ) : (
            data.content.map((n) => (
              <div
                key={n.id}
                className={`p-4 flex items-start justify-between gap-4 ${n.read ? "bg-white" : "bg-slate-50"}`}
              >
                <div>
                  <div className="text-sm font-semibold text-slate-900">{n.title}</div>
                  <div className="text-sm text-slate-600 mt-0.5">{n.message}</div>
                  <div className="text-xs text-slate-400 mt-1">{formatDateTime(n.createdAt)}</div>
                </div>
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => void markRead(n.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-slate-300 rounded-lg bg-white hover:bg-slate-100"
                  >
                    <Check className="w-3 h-3" />
                    Mark read
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </CustomerShell>
  );
}
