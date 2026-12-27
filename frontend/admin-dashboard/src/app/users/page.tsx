"use client";

import { useEffect, useState } from "react";
import { formatDateTime, type PagedResponse, type UserResponse } from "@payment-platform/shared";
import { AdminShell } from "@/components/AdminShell";

export default function UsersPage() {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<PagedResponse<UserResponse> | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), size: "15" });
    if (query.trim()) params.set("query", query.trim());

    fetch(`/api/proxy/admin/users?${params.toString()}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((d: PagedResponse<UserResponse> | null) => setData(d))
      .finally(() => setLoading(false));
  }, [query, page]);

  return (
    <AdminShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold text-slate-900">Users</h1>
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setPage(0);
              setQuery(e.target.value);
            }}
            placeholder="Search by name or email..."
            className="px-3 py-2 border border-slate-300 rounded-lg text-sm w-full sm:w-72 bg-white"
          />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading users...</div>
          ) : !data || data.content.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No users found.</div>
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.content.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3">#{u.id}</td>
                    <td className="px-4 py-3 font-medium">{u.fullName}</td>
                    <td className="px-4 py-3 text-slate-600">{u.email}</td>
                    <td className="px-4 py-3">{u.role}</td>
                    <td className="px-4 py-3">{u.status}</td>
                    <td className="px-4 py-3 text-slate-500">{formatDateTime(u.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {data && data.totalPages > 1 && (
          <div className="flex items-center justify-between text-sm">
            <button
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0}
              className="px-3 py-1.5 border border-slate-300 rounded-lg bg-white disabled:opacity-50"
            >
              Previous
            </button>
            <span>Page {data.page + 1} of {data.totalPages}</span>
            <button
              onClick={() => setPage((p) => p + 1)}
              disabled={data.last}
              className="px-3 py-1.5 border border-slate-300 rounded-lg bg-white disabled:opacity-50"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
