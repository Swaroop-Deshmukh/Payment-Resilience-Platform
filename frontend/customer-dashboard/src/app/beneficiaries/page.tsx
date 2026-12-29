"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Trash2, UserPlus } from "lucide-react";
import { formatDateTime, type BeneficiaryResponse } from "@payment-platform/shared";
import { CustomerShell } from "@/components/CustomerShell";

export default function BeneficiariesPage() {
  const [list, setList] = useState<BeneficiaryResponse[]>([]);
  const [search, setSearch] = useState("");
  const [targetWalletId, setTargetWalletId] = useState("");
  const [nickname, setNickname] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function loadBeneficiaries() {
    setLoading(true);
    try {
      const res = await fetch("/api/proxy/beneficiaries", { cache: "no-store" });
      if (res.ok) setList((await res.json()) as BeneficiaryResponse[]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadBeneficiaries();
  }, []);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/proxy/beneficiaries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetWalletId: Number.parseInt(targetWalletId, 10),
          nickname,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message ?? "Failed to add beneficiary");
        return;
      }
      setTargetWalletId("");
      setNickname("");
      await loadBeneficiaries();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: number) {
    if (!window.confirm("Remove this beneficiary?")) return;
    const res = await fetch(`/api/proxy/beneficiaries/${id}`, { method: "DELETE" });
    if (res.ok) await loadBeneficiaries();
  }

  const filtered = list.filter((b) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return b.nickname.toLowerCase().includes(q) || String(b.targetWalletId).includes(q);
  });

  return (
    <CustomerShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold text-slate-900">Saved Beneficiaries</h1>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by nickname or wallet ID..."
            className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white w-full sm:w-64"
          />
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleAdd} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row gap-3">
          <input
            type="number"
            min={1}
            required
            value={targetWalletId}
            onChange={(e) => setTargetWalletId(e.target.value)}
            placeholder="Wallet ID (e.g. 2)"
            className="px-3 py-2 border border-slate-300 rounded-lg text-sm sm:w-44"
          />
          <input
            type="text"
            required
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder="Nickname (e.g. Priya)"
            className="px-3 py-2 border border-slate-300 rounded-lg text-sm flex-1"
          />
          <button
            type="submit"
            disabled={submitting}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-slate-900 text-white text-sm font-medium rounded-lg disabled:opacity-50"
          >
            <UserPlus className="w-4 h-4" />
            {submitting ? "Adding..." : "Add Beneficiary"}
          </button>
        </form>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading beneficiaries...</div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No saved beneficiaries.</div>
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Nickname</th>
                  <th className="px-4 py-3">Wallet ID</th>
                  <th className="px-4 py-3">Added</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((b) => (
                  <tr key={b.id}>
                    <td className="px-4 py-3 font-medium">{b.nickname}</td>
                    <td className="px-4 py-3">#{b.targetWalletId}</td>
                    <td className="px-4 py-3 text-slate-500">{formatDateTime(b.createdAt)}</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => void handleDelete(b.id)}
                        className="text-red-600 hover:text-red-800 inline-flex items-center gap-1 text-xs"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </CustomerShell>
  );
}
