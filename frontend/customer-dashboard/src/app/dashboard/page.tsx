"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  ChevronRight,
  Copy,
  CreditCard,
  Plus,
  Send,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  UserPlus,
  Wallet,
} from "lucide-react";
import {
  formatDateTime,
  formatInrFromPaise,
  type BeneficiaryResponse,
  type NotificationResponse,
  type PagedResponse,
  type TransactionDetailResponse,
  type UserResponse,
  type WalletResponse,
} from "@payment-platform/shared";
import { CustomerShell } from "@/components/CustomerShell";
import { Drawer, EmptyState, Modal, Skeleton, StatusBadge, useToast } from "@/components/ui";

const QUICK_TOPUP = [500, 1000, 2000, 5000];

function parseRupeesToPaise(input: string): number | null {
  const trimmed = input.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const [whole, frac = ""] = trimmed.split(".");
  return Number.parseInt(whole ?? "0", 10) * 100 + Number.parseInt(frac.padEnd(2, "0"), 10);
}

export default function CustomerHomePage() {
  const { toast } = useToast();
  const [user, setUser] = useState<UserResponse | null>(null);
  const [wallet, setWallet] = useState<WalletResponse | null>(null);
  const [walletMissing, setWalletMissing] = useState(false);
  const [transactions, setTransactions] = useState<TransactionDetailResponse[]>([]);
  const [beneficiaries, setBeneficiaries] = useState<BeneficiaryResponse[]>([]);
  const [notifications, setNotifications] = useState<NotificationResponse[]>([]);
  const [loading, setLoading] = useState(true);

  // Interactive overlays
  const [walletDrawerOpen, setWalletDrawerOpen] = useState(false);
  const [creatingWallet, setCreatingWallet] = useState(false);
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [topUpAmount, setTopUpAmount] = useState("1000");
  const [topUpConfirm, setTopUpConfirm] = useState(false);
  const [topUpKey, setTopUpKey] = useState<string | null>(null);
  const [topUpBusy, setTopUpBusy] = useState(false);
  const [addBenOpen, setAddBenOpen] = useState(false);
  const [newBenNickname, setNewBenNickname] = useState("");
  const [newBenWalletId, setNewBenWalletId] = useState("");
  const [addBenBusy, setAddBenBusy] = useState(false);
  const [selectedTx, setSelectedTx] = useState<TransactionDetailResponse | null>(null);
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [meRes, wRes, tRes, bRes, nRes] = await Promise.all([
        fetch("/api/session/me", { cache: "no-store" }),
        fetch("/api/proxy/wallets/me", { cache: "no-store" }),
        fetch("/api/proxy/transactions/me?page=0&size=50", { cache: "no-store" }),
        fetch("/api/proxy/beneficiaries", { cache: "no-store" }),
        fetch("/api/proxy/notifications?page=0&size=3", { cache: "no-store" }),
      ]);
      if (meRes.ok) setUser((await meRes.json()) as UserResponse);
      if (wRes.ok) {
        setWallet((await wRes.json()) as WalletResponse);
        setWalletMissing(false);
      } else if (wRes.status === 404) {
        setWallet(null);
        setWalletMissing(true);
      }
      if (tRes.ok) {
        const page = (await tRes.json()) as PagedResponse<TransactionDetailResponse>;
        setTransactions(page.content);
      }
      if (bRes.ok) {
        const data = (await bRes.json()) as BeneficiaryResponse[];
        setBeneficiaries(Array.isArray(data) ? data : []);
      }
      if (nRes.ok) {
        const nPage = (await nRes.json()) as PagedResponse<NotificationResponse>;
        setNotifications(nPage.content);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleCreateWallet() {
    setCreatingWallet(true);
    try {
      const res = await fetch("/api/proxy/wallets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currency: "INR" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.message ?? "Could not create wallet", "error");
        return;
      }
      setWallet(data as WalletResponse);
      setWalletMissing(false);
      toast("Your INR wallet is ready!", "success");
    } finally {
      setCreatingWallet(false);
    }
  }

  function openTopUp() {
    setTopUpAmount("1000");
    setTopUpConfirm(false);
    setTopUpKey(crypto.randomUUID());
    setTopUpOpen(true);
  }

  async function handleTopUpSubmit() {
    const paise = parseRupeesToPaise(topUpAmount);
    if (!paise || paise <= 0) {
      toast("Enter a valid simulated INR amount.", "error");
      return;
    }
    if (!topUpConfirm) {
      setTopUpConfirm(true);
      return;
    }
    setTopUpBusy(true);
    try {
      const res = await fetch("/api/proxy/wallets/me/top-up", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": topUpKey ?? crypto.randomUUID(),
        },
        body: JSON.stringify({ amountPaise: paise }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.message ?? "Demo top-up failed", "error");
        return;
      }
      toast(`Added ${formatInrFromPaise(paise)} (simulated money).`, "success");
      setTopUpOpen(false);
      await loadAll();
    } finally {
      setTopUpBusy(false);
    }
  }

  async function handleAddBeneficiary() {
    const wId = Number.parseInt(newBenWalletId, 10);
    if (!newBenNickname.trim() || !Number.isFinite(wId) || wId <= 0) {
      toast("Enter a valid nickname and wallet ID.", "error");
      return;
    }
    setAddBenBusy(true);
    try {
      const res = await fetch("/api/proxy/beneficiaries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nickname: newBenNickname.trim(), targetWalletId: wId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.message ?? "Could not save beneficiary", "error");
        return;
      }
      toast(`Saved ${newBenNickname.trim()} to quick recipients.`, "success");
      setAddBenOpen(false);
      setNewBenNickname("");
      setNewBenWalletId("");
      await loadAll();
    } finally {
      setAddBenBusy(false);
    }
  }

  async function openTransactionDetail(ref: string) {
    const existing = transactions.find((t) => t.transactionReference === ref) ?? null;
    setSelectedTx(existing);
    const res = await fetch(`/api/proxy/transactions/${encodeURIComponent(ref)}`, { cache: "no-store" });
    if (res.ok) {
      setSelectedTx((await res.json()) as TransactionDetailResponse);
    }
  }

  const summary = useMemo(() => {
    let incoming = 0;
    let outgoing = 0;
    let completed = 0;
    for (const tx of transactions) {
      if (tx.status === "COMPLETED") {
        completed += 1;
        if (wallet && tx.destinationWalletId === wallet.id) incoming += tx.amountPaise;
        else if (wallet && tx.sourceWalletId === wallet.id) outgoing += tx.amountPaise;
      }
    }
    return { incoming, outgoing, completed };
  }, [transactions, wallet]);

  // Group last 6 months for incoming vs outgoing chart
  const monthlyData = useMemo(() => {
    const buckets = new Map<string, { label: string; incoming: number; outgoing: number }>();
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const label = d.toLocaleDateString("en-IN", { month: "short" });
      buckets.set(key, { label, incoming: 0, outgoing: 0 });
    }
    for (const tx of transactions) {
      if (tx.status !== "COMPLETED") continue;
      const d = new Date(tx.createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const b = buckets.get(key);
      if (!b || !wallet) continue;
      if (tx.destinationWalletId === wallet.id) b.incoming += tx.amountPaise;
      else if (tx.sourceWalletId === wallet.id) b.outgoing += tx.amountPaise;
    }
    const list = Array.from(buckets.entries()).map(([key, v]) => ({ key, ...v }));
    const maxVal = Math.max(100, ...list.flatMap((x) => [x.incoming, x.outgoing]));
    return { list, maxVal };
  }, [transactions, wallet]);

  if (loading) {
    return (
      <CustomerShell>
        <div className="space-y-5">
          <Skeleton className="h-48 w-full rounded-3xl" />
          <div className="grid grid-cols-3 gap-3">
            <Skeleton className="h-20 rounded-2xl" />
            <Skeleton className="h-20 rounded-2xl" />
            <Skeleton className="h-20 rounded-2xl" />
          </div>
          <Skeleton className="h-56 w-full rounded-2xl" />
        </div>
      </CustomerShell>
    );
  }

  return (
    <CustomerShell>
      <div className="space-y-6">
        {/* Hero Wallet Balance Card + Primary Actions */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#1D4ED8] text-white p-6 md:p-8 shadow-lg">
          <div className="pointer-events-none absolute -right-12 -top-12 w-56 h-56 rounded-full bg-blue-400/20 blur-2xl" />
          <div className="pointer-events-none absolute -left-8 -bottom-16 w-48 h-48 rounded-full bg-indigo-400/15 blur-2xl" />

          <div className="relative flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-sm border border-white/15 text-[11px] font-medium">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
                <span>INR Simulated Wallet</span>
                {wallet && <span className="text-blue-200 font-mono">• #{wallet.id}</span>}
              </div>

              {wallet ? (
                <button
                  type="button"
                  onClick={() => setWalletDrawerOpen(true)}
                  className="block text-left group"
                >
                  <div className="text-xs text-blue-100/80 font-medium">Available Balance</div>
                  <div className="text-4xl md:text-5xl font-bold tracking-tight tabular-nums mt-1 group-hover:text-blue-100 transition-colors">
                    {formatInrFromPaise(wallet.balancePaise)}
                  </div>
                  <div className="mt-2 inline-flex items-center gap-1 text-xs text-blue-200 group-hover:text-white">
                    <span>View wallet details</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </div>
                </button>
              ) : walletMissing ? (
                <div>
                  <div className="text-2xl font-bold">Create your INR wallet</div>
                  <p className="text-xs text-blue-100/80 mt-1 max-w-sm">
                    Activate your simulated wallet to add demo money and send instant transfers.
                  </p>
                </div>
              ) : (
                <div className="text-sm text-blue-100">Unable to load wallet balance.</div>
              )}
            </div>

            <div className="flex flex-wrap gap-3">
              {wallet ? (
                <>
                  <button
                    type="button"
                    onClick={openTopUp}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-white text-slate-900 font-semibold text-sm shadow-sm hover:bg-blue-50 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Add Money
                  </button>
                  <Link
                    href="/transfer"
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-blue-500 hover:bg-blue-400 text-white font-semibold text-sm shadow-sm transition-colors"
                  >
                    <Send className="w-4 h-4" />
                    Send Money
                  </Link>
                </>
              ) : walletMissing ? (
                <button
                  type="button"
                  onClick={() => void handleCreateWallet()}
                  disabled={creatingWallet}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-white text-slate-900 font-semibold text-sm hover:bg-blue-50 disabled:opacity-60"
                >
                  <Wallet className="w-4 h-4" />
                  {creatingWallet ? "Creating..." : "Create INR Wallet"}
                </button>
              ) : null}
            </div>
          </div>
        </section>

        {/* Horizontal Frequently Used Recipients (GPay / PhonePe feel) */}
        <section className="bg-white rounded-2xl border border-slate-200/80 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Quick Send</h2>
              <p className="text-xs text-slate-500">Tap a saved recipient to pay instantly</p>
            </div>
            <button
              type="button"
              onClick={() => setAddBenOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800 px-2.5 py-1.5 rounded-lg hover:bg-blue-50"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Add new
            </button>
          </div>
          <div className="flex gap-4 overflow-x-auto pb-1">
            {beneficiaries.map((b) => {
              const ini = b.nickname.slice(0, 2).toUpperCase();
              return (
                <Link
                  key={b.id}
                  href={`/transfer?to=${b.targetWalletId}`}
                  className="flex flex-col items-center gap-2 min-w-[74px] group"
                >
                  <div className="w-13 h-13 w-[52px] h-[52px] rounded-full bg-gradient-to-br from-blue-100 to-indigo-100 text-blue-800 border-2 border-white shadow-sm ring-1 ring-slate-200 flex items-center justify-center font-bold text-sm group-hover:scale-105 group-hover:ring-blue-400 transition-all">
                    {ini}
                  </div>
                  <div className="text-center">
                    <div className="text-xs font-semibold text-slate-800 truncate max-w-[72px]">
                      {b.nickname}
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono">#{b.targetWalletId}</div>
                  </div>
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => setAddBenOpen(true)}
              className="flex flex-col items-center gap-2 min-w-[74px] group"
            >
              <div className="w-[52px] h-[52px] rounded-full bg-slate-100 border-2 border-dashed border-slate-300 text-slate-500 flex items-center justify-center group-hover:bg-blue-50 group-hover:border-blue-400 group-hover:text-blue-700 transition-colors">
                <Plus className="w-5 h-5" />
              </div>
              <div className="text-xs font-medium text-slate-600">Add</div>
            </button>
          </div>
        </section>

        {/* Account Activity Summary Pills */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Total Received</div>
              <div className="text-lg font-bold text-slate-900 tabular-nums">
                {formatInrFromPaise(summary.incoming)}
              </div>
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <TrendingDown className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Total Sent</div>
              <div className="text-lg font-bold text-slate-900 tabular-nums">
                {formatInrFromPaise(summary.outgoing)}
              </div>
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Completed Transfers</div>
              <div className="text-lg font-bold text-slate-900 tabular-nums">{summary.completed}</div>
            </div>
          </div>
        </section>

        {/* Chart + Notification Preview Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Monthly Incoming / Outgoing Chart */}
          <section className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Cashflow Overview</h2>
                <p className="text-xs text-slate-500">Incoming vs outgoing (last 6 months)</p>
              </div>
              <div className="flex items-center gap-4 text-[11px] font-medium">
                <span className="inline-flex items-center gap-1.5 text-slate-600">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
                  Incoming
                </span>
                <span className="inline-flex items-center gap-1.5 text-slate-600">
                  <span className="w-2.5 h-2.5 rounded-sm bg-blue-600" />
                  Outgoing
                </span>
              </div>
            </div>

            <div className="grid grid-cols-6 gap-2 sm:gap-4 items-end h-44 pt-4">
              {monthlyData.list.map((m) => {
                const inPct = Math.round((m.incoming / monthlyData.maxVal) * 100);
                const outPct = Math.round((m.outgoing / monthlyData.maxVal) * 100);
                const active = hoveredMonth === m.key;
                return (
                  <div
                    key={m.key}
                    onMouseEnter={() => setHoveredMonth(m.key)}
                    onMouseLeave={() => setHoveredMonth(null)}
                    className="relative flex flex-col items-center h-full justify-end group"
                  >
                    {active && (
                      <div className="absolute -top-2 z-10 whitespace-nowrap bg-slate-900 text-white text-[10px] px-2 py-1 rounded-lg shadow-md pointer-events-none">
                        <div className="text-emerald-300">In: {formatInrFromPaise(m.incoming)}</div>
                        <div className="text-blue-300">Out: {formatInrFromPaise(m.outgoing)}</div>
                      </div>
                    )}
                    <div className="flex items-end gap-1 h-32 w-full justify-center">
                      <div
                        className="w-3 sm:w-4 rounded-t-md bg-emerald-500 transition-all duration-300 group-hover:bg-emerald-400"
                        style={{ height: `${Math.max(m.incoming > 0 ? 6 : 2, inPct)}%` }}
                      />
                      <div
                        className="w-3 sm:w-4 rounded-t-md bg-blue-600 transition-all duration-300 group-hover:bg-blue-500"
                        style={{ height: `${Math.max(m.outgoing > 0 ? 6 : 2, outPct)}%` }}
                      />
                    </div>
                    <div className="mt-2 text-[11px] font-medium text-slate-500">{m.label}</div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Notification Preview */}
          <section className="bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-blue-700" />
                <h2 className="text-sm font-bold text-slate-900">Alerts</h2>
              </div>
              <Link href="/transactions" className="text-[11px] font-semibold text-blue-700 hover:underline">
                Activity
              </Link>
            </div>
            {notifications.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-xs text-slate-500 text-center py-6">
                No recent notifications.
              </div>
            ) : (
              <div className="space-y-3 flex-1">
                {notifications.map((n) => (
                  <Link
                    key={n.id}
                    href="/transactions"
                    className={`block p-3 rounded-xl border transition-colors ${
                      !n.read
                        ? "bg-blue-50/60 border-blue-100 hover:bg-blue-50"
                        : "bg-slate-50/60 border-slate-100 hover:bg-slate-100/70"
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-900 truncate">{n.title}</div>
                    <div className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">{n.message}</div>
                    <div className="text-[10px] text-slate-400 mt-1">{formatDateTime(n.createdAt)}</div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Recent Transaction Activity */}
        <section className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Recent Activity</h2>
              <p className="text-xs text-slate-500">Tap any transfer to view receipt</p>
            </div>
            <Link
              href="/transactions"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-800"
            >
              View Passbook
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {transactions.length === 0 ? (
            <EmptyState
              icon={<ArrowUpRight className="w-5 h-5" />}
              title="No transactions yet"
              description="Add simulated money or send your first payment to see activity here."
              action={
                wallet ? (
                  <button
                    type="button"
                    onClick={openTopUp}
                    className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold"
                  >
                    Add Demo Money
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {transactions.slice(0, 6).map((tx) => {
                const incoming = wallet ? tx.destinationWalletId === wallet.id : false;
                return (
                  <button
                    key={tx.transactionReference}
                    type="button"
                    onClick={() => void openTransactionDetail(tx.transactionReference)}
                    className="w-full px-5 py-3.5 flex items-center gap-3.5 hover:bg-slate-50 transition-colors text-left"
                  >
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                        incoming
                          ? "bg-emerald-50 text-emerald-600"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {incoming ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {incoming
                          ? `Received from Wallet #${tx.sourceWalletId}`
                          : `Paid to Wallet #${tx.destinationWalletId}`}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2">
                        <span>{formatDateTime(tx.createdAt)}</span>
                        <span className="font-mono truncate hidden sm:inline">
                          {tx.transactionReference.slice(0, 12)}...
                        </span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`text-sm font-bold tabular-nums ${
                          incoming ? "text-emerald-600" : "text-slate-900"
                        }`}
                      >
                        {incoming ? "+" : "−"}
                        {formatInrFromPaise(tx.amountPaise)}
                      </div>
                      <div className="mt-0.5">
                        <StatusBadge status={tx.status} />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Wallet Details Drawer */}
      <Drawer
        open={walletDrawerOpen}
        onClose={() => setWalletDrawerOpen(false)}
        title="Wallet Details"
        subtitle="Simulated INR Account"
      >
        {wallet && (
          <div className="space-y-5">
            <div className="rounded-2xl bg-slate-900 text-white p-5">
              <div className="text-xs text-slate-400">Available Balance</div>
              <div className="text-3xl font-bold tabular-nums mt-1">
                {formatInrFromPaise(wallet.balancePaise)}
              </div>
              <div className="mt-3 flex items-center justify-between text-xs text-slate-300">
                <span>Wallet ID: #{wallet.id}</span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(String(wallet.id));
                    toast("Wallet ID copied", "success");
                  }}
                  className="inline-flex items-center gap-1 hover:text-white"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy
                </button>
              </div>
            </div>

            <dl className="divide-y divide-slate-100 text-sm">
              <div className="py-3 flex justify-between">
                <dt className="text-slate-500">Account Holder</dt>
                <dd className="font-medium text-slate-900">{user?.fullName ?? "—"}</dd>
              </div>
              <div className="py-3 flex justify-between">
                <dt className="text-slate-500">Currency</dt>
                <dd className="font-medium text-slate-900">{wallet.currency}</dd>
              </div>
              <div className="py-3 flex justify-between">
                <dt className="text-slate-500">Created</dt>
                <dd className="text-slate-700">{formatDateTime(wallet.createdAt)}</dd>
              </div>
              <div className="py-3 flex justify-between">
                <dt className="text-slate-500">Last Updated</dt>
                <dd className="text-slate-700">{formatDateTime(wallet.updatedAt)}</dd>
              </div>
            </dl>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setWalletDrawerOpen(false);
                  openTopUp();
                }}
                className="flex-1 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold"
              >
                Add Money
              </button>
              <Link
                href="/transfer"
                className="flex-1 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold text-center"
              >
                Send Money
              </Link>
            </div>
          </div>
        )}
      </Drawer>

      {/* Add Demo Money Modal */}
      <Modal
        open={topUpOpen}
        onClose={() => setTopUpOpen(false)}
        title="Add Demo Money"
        subtitle="Simulated funds only — credited from the system demo wallet"
      >
        <div className="space-y-4">
          {!topUpConfirm ? (
            <>
              <div className="grid grid-cols-4 gap-2">
                {QUICK_TOPUP.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setTopUpAmount(String(amt))}
                    className={`py-2 rounded-xl text-xs font-semibold border transition-colors ${
                      topUpAmount === String(amt)
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    ₹{amt.toLocaleString("en-IN")}
                  </button>
                ))}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Amount (INR)
                </label>
                <input
                  type="text"
                  value={topUpAmount}
                  onChange={(e) => setTopUpAmount(e.target.value)}
                  className="w-full px-4 py-3 text-lg font-bold border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="1000"
                />
              </div>
              <button
                type="button"
                onClick={() => void handleTopUpSubmit()}
                className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold"
              >
                Continue to Confirm
              </button>
            </>
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-blue-50 border border-blue-100 text-center">
                <div className="text-xs text-blue-700 font-medium">Simulated Top-Up Amount</div>
                <div className="text-3xl font-bold text-slate-900 mt-1 tabular-nums">
                  {formatInrFromPaise(parseRupeesToPaise(topUpAmount) ?? 0)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  To Wallet #{wallet?.id} • Recorded via double-entry ledger
                </div>
              </div>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setTopUpConfirm(false)}
                  disabled={topUpBusy}
                  className="flex-1 py-2.5 rounded-xl border border-slate-300 text-sm font-medium"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => void handleTopUpSubmit()}
                  disabled={topUpBusy}
                  className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-60"
                >
                  {topUpBusy ? "Processing..." : "Confirm Add Money"}
                </button>
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* Add Beneficiary Modal */}
      <Modal
        open={addBenOpen}
        onClose={() => setAddBenOpen(false)}
        title="Save Beneficiary"
        subtitle="Add a frequent recipient for one-tap transfers"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Nickname</label>
            <input
              type="text"
              value={newBenNickname}
              onChange={(e) => setNewBenNickname(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm"
              placeholder="e.g. Rohan"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Target Wallet ID</label>
            <input
              type="number"
              min={1}
              value={newBenWalletId}
              onChange={(e) => setNewBenWalletId(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm"
              placeholder="e.g. 5"
            />
          </div>
          <button
            type="button"
            onClick={() => void handleAddBeneficiary()}
            disabled={addBenBusy}
            className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold disabled:opacity-60"
          >
            {addBenBusy ? "Saving..." : "Save Recipient"}
          </button>
        </div>
      </Modal>

      {/* Transaction Receipt Drawer */}
      <Drawer
        open={selectedTx !== null}
        onClose={() => setSelectedTx(null)}
        title="Payment Receipt"
        subtitle={selectedTx?.transactionReference}
      >
        {selectedTx && (
          <div className="space-y-5">
            <div className="text-center py-4 border-b border-slate-100">
              <div className="text-3xl font-bold tabular-nums text-slate-900">
                {formatInrFromPaise(selectedTx.amountPaise)}
              </div>
              <div className="mt-2">
                <StatusBadge status={selectedTx.status} />
              </div>
              <div className="text-xs text-slate-500 mt-2">
                {formatDateTime(selectedTx.createdAt)}
              </div>
            </div>
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Reference</dt>
                <dd className="font-mono text-xs text-slate-800 break-all text-right">
                  {selectedTx.transactionReference}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">From Wallet</dt>
                <dd className="font-medium">#{selectedTx.sourceWalletId}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">To Wallet</dt>
                <dd className="font-medium">#{selectedTx.destinationWalletId}</dd>
              </div>
            </dl>
            {selectedTx.ledgerEntries && selectedTx.ledgerEntries.length > 0 && (
              <div className="pt-4 border-t border-slate-100">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Ledger Entries
                </div>
                <div className="space-y-2">
                  {selectedTx.ledgerEntries.map((le) => (
                    <div
                      key={le.id}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs"
                    >
                      <span className="font-medium">
                        {le.entryType} • Wallet #{le.walletId}
                      </span>
                      <span className="font-bold tabular-nums">
                        {formatInrFromPaise(le.amountPaise)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <Link
              href={`/transactions/${encodeURIComponent(selectedTx.transactionReference)}`}
              className="block w-full py-2.5 rounded-xl bg-slate-900 text-white text-center text-sm font-semibold"
            >
              Open Full Receipt
            </Link>
          </div>
        )}
      </Drawer>
    </CustomerShell>
  );
}
