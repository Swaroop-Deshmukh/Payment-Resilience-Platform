"use client";

import { useCallback, useEffect, useState } from "react";
import { Mail, RefreshCw, Search, Shield, UserCheck, Users } from "lucide-react";
import {
  formatDateTime,
  type PagedResponse,
  type UserResponse,
} from "@payment-platform/shared";
import { AdminShell } from "@/components/AdminShell";
import { Drawer, EmptyState, Skeleton, StatusBadge } from "@/components/ui";

export default function AdminCustomersPage() {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<PagedResponse<UserResponse> | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedUser, setSelectedUser] = useState<UserResponse | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedQuery(query);
      setPage(0);
    }, 250);
    return () => window.clearTimeout(t);
  }, [query]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), size: "15" });
      if (debouncedQuery.trim()) qs.set("query", debouncedQuery.trim());
      const res = await fetch(`/api/proxy/admin/users?${qs.toString()}`, { cache: "no-store" });
      if (res.ok) setData((await res.json()) as PagedResponse<UserResponse>);
    } finally {
      setLoading(false);
    }
  }, [page, debouncedQuery]);

  useEffect(() => {
    void load();
  }, [load]);

  const users = data?.content ?? [];
  const adminCount = users.filter((u) => u.role === "ADMIN").length;
  const activeCount = users.filter((u) => u.status === "ACTIVE").length;

  return (
    <AdminShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Customers</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Search accounts, inspect roles, statuses, and registration history.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold hover:bg-slate-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Total Matching Users</div>
              <div className="text-xl font-bold tabular-nums">{data?.totalElements ?? "—"}</div>
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Active (This Page)</div>
              <div className="text-xl font-bold tabular-nums">{activeCount}</div>
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Admins (This Page)</div>
              <div className="text-xl font-bold tabular-nums">{adminCount}</div>
            </div>
          </div>
        </div>

        {/* Search */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search customers by name or email..."
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* Table */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          {loading ? (
            <div className="p-6 space-y-3">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : users.length === 0 ? (
            <EmptyState
              icon={<Users className="w-5 h-5" />}
              title="No customers found"
              description="Try searching with a different name or email address."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Customer</th>
                    <th className="px-5 py-3">ID</th>
                    <th className="px-5 py-3">Role</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Registered</th>
                    <th className="px-5 py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => {
                    const ini = u.fullName
                      .split(" ")
                      .map((p) => p[0])
                      .join("")
                      .slice(0, 2)
                      .toUpperCase();
                    return (
                      <tr
                        key={u.id}
                        onClick={() => setSelectedUser(u)}
                        className="hover:bg-slate-50 cursor-pointer transition-colors"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-slate-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                              {ini}
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 truncate">{u.fullName}</div>
                              <div className="text-xs text-slate-500 truncate">{u.email}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 font-mono text-xs text-slate-600">#{u.id}</td>
                        <td className="px-5 py-3.5">
                          <StatusBadge status={u.role} />
                        </td>
                        <td className="px-5 py-3.5">
                          <StatusBadge status={u.status} />
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                          {formatDateTime(u.createdAt)}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedUser(u);
                            }}
                            className="text-xs font-semibold text-blue-700 hover:underline"
                          >
                            Inspect
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Pagination */}
        {data && data.totalPages > 1 && (
          <div className="flex items-center justify-between text-xs text-slate-600">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0}
              className="px-3.5 py-2 border border-slate-300 rounded-xl bg-white disabled:opacity-50"
            >
              Previous
            </button>
            <span>
              Page {data.page + 1} of {data.totalPages} ({data.totalElements} total)
            </span>
            <button
              type="button"
              onClick={() => setPage((p) => p + 1)}
              disabled={data.last}
              className="px-3.5 py-2 border border-slate-300 rounded-xl bg-white disabled:opacity-50"
            >
              Next
            </button>
          </div>
        )}
      </div>

      {/* Customer Detail Drawer */}
      <Drawer
        open={selectedUser !== null}
        onClose={() => setSelectedUser(null)}
        title="Customer Profile"
        subtitle={selectedUser ? `Account #${selectedUser.id}` : undefined}
      >
        {selectedUser && (
          <div className="space-y-6">
            <div className="p-5 rounded-2xl bg-slate-900 text-white flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-blue-600 text-white font-bold text-lg flex items-center justify-center shrink-0">
                {selectedUser.fullName.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="font-bold text-base truncate">{selectedUser.fullName}</div>
                <div className="text-xs text-slate-300 truncate flex items-center gap-1.5 mt-0.5">
                  <Mail className="w-3.5 h-3.5" />
                  {selectedUser.email}
                </div>
              </div>
            </div>

            <dl className="divide-y divide-slate-100 text-sm">
              <div className="py-3 flex justify-between">
                <dt className="text-slate-500">Customer ID</dt>
                <dd className="font-mono font-semibold">#{selectedUser.id}</dd>
              </div>
              <div className="py-3 flex justify-between items-center">
                <dt className="text-slate-500">Role</dt>
                <dd><StatusBadge status={selectedUser.role} /></dd>
              </div>
              <div className="py-3 flex justify-between items-center">
                <dt className="text-slate-500">Account Status</dt>
                <dd><StatusBadge status={selectedUser.status} /></dd>
              </div>
              <div className="py-3 flex justify-between">
                <dt className="text-slate-500">Registered On</dt>
                <dd className="text-xs text-slate-700">{formatDateTime(selectedUser.createdAt)}</dd>
              </div>
            </dl>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
              Password hashes and authentication secrets are strictly excluded from all admin APIs.
              Individual wallet balances are protected under ownership RBAC; inspect ledger activity
              from the <strong>Payments</strong> investigation tab.
            </div>
          </div>
        )}
      </Drawer>
    </AdminShell>
  );
}
