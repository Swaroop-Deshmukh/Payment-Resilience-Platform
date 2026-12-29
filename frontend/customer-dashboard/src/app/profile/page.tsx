"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import {
  Bell,
  Copy,
  KeyRound,
  LogOut,
  ShieldCheck,
  User as UserIcon,
  Wallet,
} from "lucide-react";
import {
  formatDateTime,
  formatInrFromPaise,
  type UserResponse,
  type WalletResponse,
} from "@payment-platform/shared";
import { CustomerShell } from "@/components/CustomerShell";
import { Skeleton, StatusBadge, useToast } from "@/components/ui";

export default function ProfilePage() {
  const router = useRouter();
  const { toast } = useToast();
  const [user, setUser] = useState<UserResponse | null>(null);
  const [wallet, setWallet] = useState<WalletResponse | null>(null);
  const [loading, setLoading] = useState(true);

  // Password form
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwBusy, setPwBusy] = useState(false);

  // Notification preferences (persisted locally per user)
  const [prefs, setPrefs] = useState({
    transfers: true,
    topUps: true,
    security: true,
  });

  useEffect(() => {
    Promise.all([
      fetch("/api/session/me", { cache: "no-store" }),
      fetch("/api/proxy/wallets/me", { cache: "no-store" }),
    ])
      .then(async ([uRes, wRes]) => {
        if (uRes.ok) {
          const u = (await uRes.json()) as UserResponse;
          setUser(u);
          try {
            const saved = localStorage.getItem(`payresilient-prefs-${u.id}`);
            if (saved) setPrefs(JSON.parse(saved));
          } catch {
            // ignore
          }
        }
        if (wRes.ok) setWallet((await wRes.json()) as WalletResponse);
      })
      .finally(() => setLoading(false));
  }, []);

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast("New password must be at least 8 characters.", "error");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast("New passwords do not match.", "error");
      return;
    }
    setPwBusy(true);
    try {
      const res = await fetch("/api/proxy/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.message ?? "Could not change password.", "error");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast("Password updated successfully!", "success");
    } finally {
      setPwBusy(false);
    }
  }

  function togglePref(key: keyof typeof prefs) {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    if (user) {
      try {
        localStorage.setItem(`payresilient-prefs-${user.id}`, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
    toast("Notification preference saved.", "success");
  }

  async function handleLogout() {
    await fetch("/api/session/logout", { method: "POST" });
    router.replace("/login");
  }

  if (loading) {
    return (
      <CustomerShell>
        <div className="space-y-4">
          <Skeleton className="h-36 rounded-3xl" />
          <Skeleton className="h-56 rounded-2xl" />
        </div>
      </CustomerShell>
    );
  }

  const initials = (user?.fullName ?? "U")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <CustomerShell>
      <div className="space-y-6">
        {/* Profile Hero Card */}
        <section className="bg-gradient-to-br from-slate-900 via-slate-800 to-blue-900 text-white rounded-3xl p-6 md:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 shadow-md">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center text-2xl font-bold shrink-0">
              {initials}
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-bold">{user?.fullName}</h1>
              <div className="text-sm text-blue-100/80">{user?.email}</div>
              <div className="mt-2 flex flex-wrap gap-2">
                {user && <StatusBadge status={user.status} />}
                <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-[11px] font-semibold">
                  {user?.role}
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-sm font-semibold transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Account Information */}
          <section className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <UserIcon className="w-4 h-4 text-blue-700" />
              Account Information
            </div>
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="py-3 flex justify-between">
                <dt className="text-slate-500">Customer ID</dt>
                <dd className="font-mono font-medium">#{user?.id}</dd>
              </div>
              <div className="py-3 flex justify-between">
                <dt className="text-slate-500">Full Name</dt>
                <dd className="font-medium text-slate-900">{user?.fullName}</dd>
              </div>
              <div className="py-3 flex justify-between">
                <dt className="text-slate-500">Email</dt>
                <dd className="text-slate-700 truncate max-w-[200px]">{user?.email}</dd>
              </div>
              <div className="py-3 flex justify-between">
                <dt className="text-slate-500">Member Since</dt>
                <dd className="text-slate-700 text-xs">{user ? formatDateTime(user.createdAt) : "—"}</dd>
              </div>
            </dl>
          </section>

          {/* Wallet Information */}
          <section className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Wallet className="w-4 h-4 text-blue-700" />
              Wallet Information
            </div>
            {wallet ? (
              <dl className="divide-y divide-slate-100 text-sm">
                <div className="py-3 flex justify-between items-center">
                  <dt className="text-slate-500">Wallet ID</dt>
                  <dd className="flex items-center gap-2 font-mono font-semibold">
                    #{wallet.id}
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(String(wallet.id));
                        toast("Wallet ID copied!", "success");
                      }}
                      aria-label="Copy wallet ID"
                    >
                      <Copy className="w-3.5 h-3.5 text-slate-400 hover:text-slate-800" />
                    </button>
                  </dd>
                </div>
                <div className="py-3 flex justify-between">
                  <dt className="text-slate-500">Currency</dt>
                  <dd className="font-medium">{wallet.currency} (Simulated)</dd>
                </div>
                <div className="py-3 flex justify-between">
                  <dt className="text-slate-500">Available Balance</dt>
                  <dd className="font-bold text-emerald-700 tabular-nums">
                    {formatInrFromPaise(wallet.balancePaise)}
                  </dd>
                </div>
                <div className="py-3 flex justify-between">
                  <dt className="text-slate-500">Last Updated</dt>
                  <dd className="text-xs text-slate-700">{formatDateTime(wallet.updatedAt)}</dd>
                </div>
              </dl>
            ) : (
              <p className="text-sm text-slate-500">
                No INR wallet created yet. Create one from the Home screen.
              </p>
            )}
          </section>

          {/* Change Password */}
          <section className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <KeyRound className="w-4 h-4 text-blue-700" />
              Change Password
            </div>
            <form onSubmit={(e) => void handleChangePassword(e)} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Current Password
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={pwBusy}
                className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold disabled:opacity-60"
              >
                {pwBusy ? "Updating..." : "Update Password"}
              </button>
            </form>
          </section>

          {/* Security & Notification Preferences */}
          <div className="space-y-5">
            <section className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Bell className="w-4 h-4 text-blue-700" />
                Notification Preferences
              </div>
              {(
                [
                  ["transfers", "Transfer alerts", "Get notified on sent & received payments"],
                  ["topUps", "Demo top-up alerts", "Get notified when simulated funds are added"],
                  ["security", "Security alerts", "Password & session change notifications"],
                ] as const
              ).map(([key, label, desc]) => (
                <div key={key} className="flex items-center justify-between gap-3 py-2">
                  <div>
                    <div className="text-sm font-medium text-slate-900">{label}</div>
                    <div className="text-xs text-slate-500">{desc}</div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={prefs[key]}
                    onClick={() => togglePref(key)}
                    className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                      prefs[key] ? "bg-blue-600" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                        prefs[key] ? "translate-x-5" : ""
                      }`}
                    />
                  </button>
                </div>
              ))}
            </section>

            <section className="bg-blue-50/70 rounded-2xl border border-blue-100 p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-blue-950">
                <ShieldCheck className="w-4 h-4 text-blue-700" />
                Security Information
              </div>
              <ul className="text-xs text-blue-900/85 space-y-1.5 leading-relaxed">
                <li>• Your session JWT is stored in an <strong>HttpOnly</strong> server-managed cookie.</li>
                <li>• Transfers use idempotency keys and pessimistic PostgreSQL locks.</li>
                <li>• This environment uses <strong>simulated INR only</strong> — no real bank connections.</li>
              </ul>
            </section>
          </div>
        </div>
      </div>
    </CustomerShell>
  );
}
