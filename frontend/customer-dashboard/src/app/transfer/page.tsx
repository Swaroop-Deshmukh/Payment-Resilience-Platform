"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  Printer,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react";
import {
  formatDateTime,
  formatInrFromPaise,
  transferSchema,
  type BeneficiaryResponse,
  type PagedResponse,
  type TransactionDetailResponse,
  type TransferResponse,
  type UserResponse,
  type WalletResponse,
} from "@payment-platform/shared";
import { CustomerShell } from "@/components/CustomerShell";
import { StatusBadge, useToast } from "@/components/ui";

const QUICK_AMOUNTS = [100, 500, 1000, 2000, 5000];

function parseRupeesToPaise(input: string): number | null {
  const trimmed = input.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const [whole, frac = ""] = trimmed.split(".");
  return Number.parseInt(whole ?? "0", 10) * 100 + Number.parseInt(frac.padEnd(2, "0"), 10);
}

function TransferFlow() {
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [user, setUser] = useState<UserResponse | null>(null);
  const [wallet, setWallet] = useState<WalletResponse | null>(null);
  const [beneficiaries, setBeneficiaries] = useState<BeneficiaryResponse[]>([]);
  const [recentWalletIds, setRecentWalletIds] = useState<number[]>([]);

  // Step 1: Recipient
  const [search, setSearch] = useState("");
  const [destWalletId, setDestWalletId] = useState("");
  const [recipientLabel, setRecipientLabel] = useState<string>("");
  const [showSaveBen, setShowSaveBen] = useState(false);
  const [newBenNick, setNewBenNick] = useState("");

  // Step 2: Amount & description
  const [amountInr, setAmountInr] = useState("");
  const [description, setDescription] = useState("");

  // Step 3/4: Review & Result
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TransferResponse | null>(null);
  const [failedMessage, setFailedMessage] = useState<string | null>(null);

  useEffect(() => {
    const preselect = searchParams.get("to");
    if (preselect && /^\d+$/.test(preselect)) {
      setDestWalletId(preselect);
    }
  }, [searchParams]);

  useEffect(() => {
    Promise.all([
      fetch("/api/session/me", { cache: "no-store" }),
      fetch("/api/proxy/wallets/me", { cache: "no-store" }),
      fetch("/api/proxy/beneficiaries", { cache: "no-store" }),
      fetch("/api/proxy/transactions/me?page=0&size=20", { cache: "no-store" }),
    ])
      .then(async ([meRes, wRes, bRes, tRes]) => {
        if (meRes.ok) setUser((await meRes.json()) as UserResponse);
        let myWallet: WalletResponse | null = null;
        if (wRes.ok) {
          myWallet = (await wRes.json()) as WalletResponse;
          setWallet(myWallet);
        }
        if (bRes.ok) {
          const bData = (await bRes.json()) as BeneficiaryResponse[];
          setBeneficiaries(Array.isArray(bData) ? bData : []);
        }
        if (tRes.ok) {
          const tPage = (await tRes.json()) as PagedResponse<TransactionDetailResponse>;
          const ids = new Set<number>();
          for (const tx of tPage.content) {
            if (myWallet && tx.sourceWalletId === myWallet.id) ids.add(tx.destinationWalletId);
            else if (myWallet && tx.destinationWalletId === myWallet.id) ids.add(tx.sourceWalletId);
          }
          setRecentWalletIds(Array.from(ids).slice(0, 6));
        }
      })
      .catch(() => null);
  }, []);

  const filteredBeneficiaries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return beneficiaries;
    return beneficiaries.filter(
      (b) => b.nickname.toLowerCase().includes(q) || String(b.targetWalletId).includes(q)
    );
  }, [beneficiaries, search]);

  const parsedDest = Number.parseInt(destWalletId, 10);
  const parsedPaise = parseRupeesToPaise(amountInr);
  const selectedBen = beneficiaries.find((b) => b.targetWalletId === parsedDest);

  useEffect(() => {
    if (selectedBen) setRecipientLabel(selectedBen.nickname);
    else if (Number.isFinite(parsedDest) && parsedDest > 0) setRecipientLabel(`Wallet #${parsedDest}`);
    else setRecipientLabel("");
  }, [selectedBen, parsedDest]);

  function selectRecipient(id: number, label: string) {
    setDestWalletId(String(id));
    setRecipientLabel(label);
    setError(null);
  }

  async function saveNewBeneficiary() {
    if (!newBenNick.trim() || !Number.isFinite(parsedDest) || parsedDest <= 0) {
      toast("Enter a nickname and valid wallet ID.", "error");
      return;
    }
    const res = await fetch("/api/proxy/beneficiaries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nickname: newBenNick.trim(), targetWalletId: parsedDest }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast(data.message ?? "Could not save beneficiary", "error");
      return;
    }
    const created = data as BeneficiaryResponse;
    setBeneficiaries((prev) => [created, ...prev]);
    setRecipientLabel(created.nickname);
    setNewBenNick("");
    setShowSaveBen(false);
    toast(`Saved ${created.nickname}!`, "success");
  }

  function goToStep2() {
    setError(null);
    if (!wallet) {
      setError("Create an INR wallet on Home before sending money.");
      return;
    }
    if (!Number.isFinite(parsedDest) || parsedDest <= 0) {
      setError("Select a beneficiary or enter a valid destination wallet ID.");
      return;
    }
    if (parsedDest === wallet.id) {
      setError("You cannot transfer money to your own wallet.");
      return;
    }
    setStep(2);
  }

  function goToStep3() {
    setError(null);
    if (!wallet) return;
    if (parsedPaise === null || parsedPaise <= 0) {
      setError("Enter a valid INR amount (up to 2 decimal places).");
      return;
    }
    const validation = transferSchema.safeParse({
      sourceWalletId: wallet.id,
      destinationWalletId: parsedDest,
      amountPaise: parsedPaise,
    });
    if (!validation.success) {
      setError(validation.error.issues[0]?.message ?? "Invalid transfer details.");
      return;
    }
    if (parsedPaise > wallet.balancePaise) {
      setError("Insufficient balance in your INR wallet.");
      return;
    }
    setIdempotencyKey(crypto.randomUUID());
    setStep(3);
  }

  async function handleConfirmPay() {
    if (!wallet || parsedPaise === null || !idempotencyKey) return;
    setSubmitting(true);
    setError(null);
    setFailedMessage(null);
    try {
      const res = await fetch("/api/proxy/transfers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({
          sourceWalletId: wallet.id,
          destinationWalletId: parsedDest,
          amountPaise: parsedPaise,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFailedMessage(data.message ?? "Transfer could not be completed.");
        setResult(null);
        setStep(4);
        return;
      }
      setResult(data as TransferResponse);
      setStep(4);
      toast("Payment completed successfully!", "success");
    } catch {
      setFailedMessage("Network error. Retry safely with the same idempotency key.");
      setResult(null);
      setStep(4);
    } finally {
      setSubmitting(false);
    }
  }

  function resetFlow() {
    setStep(1);
    setDestWalletId("");
    setAmountInr("");
    setDescription("");
    setIdempotencyKey(null);
    setError(null);
    setResult(null);
    setFailedMessage(null);
  }

  const steps = [
    { n: 1, label: "Recipient" },
    { n: 2, label: "Amount" },
    { n: 3, label: "Review" },
    { n: 4, label: "Receipt" },
  ] as const;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Send Money</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Instant simulated INR transfer protected by idempotency keys & double-entry ledger.
        </p>
      </div>

      {/* 4-Step Progress Stepper */}
      <div className="flex items-center justify-between bg-white border border-slate-200/80 rounded-2xl px-4 py-3">
        {steps.map((s, idx) => {
          const active = step === s.n;
          const done = step > s.n;
          return (
            <div key={s.n} className="flex items-center flex-1 last:flex-none">
              <div className="flex items-center gap-2">
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                    active
                      ? "bg-blue-600 text-white"
                      : done
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {done ? "✓" : s.n}
                </div>
                <span
                  className={`text-xs font-semibold hidden sm:inline ${
                    active ? "text-slate-900" : done ? "text-emerald-700" : "text-slate-400"
                  }`}
                >
                  {s.label}
                </span>
              </div>
              {idx < steps.length - 1 && (
                <div
                  className={`flex-1 h-0.5 mx-2 sm:mx-3 rounded ${
                    done ? "bg-emerald-500" : "bg-slate-200"
                  }`}
                />
              )}
            </div>
          );
        })}
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700 flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* STEP 1 — RECIPIENT */}
      {step === 1 && (
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search saved recipients by name or wallet ID..."
              className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {filteredBeneficiaries.length > 0 && (
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                <Users className="w-3.5 h-3.5" />
                Saved Beneficiaries
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {filteredBeneficiaries.map((b) => {
                  const selected = parsedDest === b.targetWalletId;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => selectRecipient(b.targetWalletId, b.nickname)}
                      className={`p-3.5 rounded-xl border text-left flex items-center gap-3 transition-all ${
                        selected
                          ? "bg-blue-50 border-blue-500 ring-1 ring-blue-500"
                          : "bg-white border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-600 to-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                        {b.nickname.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {b.nickname}
                        </div>
                        <div className="text-xs text-slate-500 font-mono">
                          Wallet #{b.targetWalletId}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {recentWalletIds.length > 0 && (
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Recent Wallets
              </div>
              <div className="flex flex-wrap gap-2">
                {recentWalletIds.map((wid) => {
                  const ben = beneficiaries.find((b) => b.targetWalletId === wid);
                  const selected = parsedDest === wid;
                  return (
                    <button
                      key={wid}
                      type="button"
                      onClick={() => selectRecipient(wid, ben ? ben.nickname : `Wallet #${wid}`)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                        selected
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {ben ? `${ben.nickname} (#${wid})` : `Wallet #${wid}`}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 space-y-3">
            <label className="block text-xs font-semibold text-slate-700">
              Or enter Destination Wallet ID
            </label>
            <div className="flex gap-2">
              <input
                type="number"
                min={1}
                value={destWalletId}
                onChange={(e) => setDestWalletId(e.target.value)}
                placeholder="e.g. 5"
                className="flex-1 px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {Number.isFinite(parsedDest) && parsedDest > 0 && !selectedBen && (
                <button
                  type="button"
                  onClick={() => setShowSaveBen((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 rounded-xl text-xs font-medium hover:bg-slate-50"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Save
                </button>
              )}
            </div>
            {showSaveBen && (
              <div className="flex gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <input
                  type="text"
                  value={newBenNick}
                  onChange={(e) => setNewBenNick(e.target.value)}
                  placeholder="Recipient nickname"
                  className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                />
                <button
                  type="button"
                  onClick={() => void saveNewBeneficiary()}
                  className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-semibold"
                >
                  Add
                </button>
              </div>
            )}
          </div>

          {Number.isFinite(parsedDest) && parsedDest > 0 && (
            <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-blue-700" />
                <div className="text-xs">
                  <div className="font-semibold text-slate-900">Recipient: {recipientLabel}</div>
                  <div className="text-slate-600">Confirm wallet ID #{parsedDest} before paying</div>
                </div>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={goToStep2}
            className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold flex items-center justify-center gap-2"
          >
            Continue to Amount
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* STEP 2 — AMOUNT */}
      {step === 2 && (
        <div className="bg-white border border-slate-200/80 rounded-2xl p-6 space-y-6">
          <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-100">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center">
                {(recipientLabel || "W").slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-900">{recipientLabel}</div>
                <div className="text-xs text-slate-500 font-mono">Wallet #{parsedDest}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              Change
            </button>
          </div>

          <div className="text-center py-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Enter Amount (INR)
            </label>
            <div className="mt-2 flex items-center justify-center gap-1">
              <span className="text-3xl font-bold text-slate-400">₹</span>
              <input
                type="text"
                inputMode="decimal"
                value={amountInr}
                onChange={(e) => setAmountInr(e.target.value)}
                placeholder="0.00"
                className="w-48 text-center text-4xl font-bold text-slate-900 bg-transparent border-b-2 border-slate-200 focus:border-blue-600 focus:outline-none py-1 tabular-nums"
              />
            </div>
            <div className="text-xs text-slate-500 mt-3">
              Available balance:{" "}
              <span className="font-semibold text-slate-800">
                {wallet ? formatInrFromPaise(wallet.balancePaise) : "—"}
              </span>
              {wallet && parsedPaise !== null && parsedPaise > 0 && parsedPaise <= wallet.balancePaise && (
                <span className="ml-2 text-emerald-700">
                  (After: {formatInrFromPaise(wallet.balancePaise - parsedPaise)})
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-2">
            {QUICK_AMOUNTS.map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setAmountInr(String(amt))}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                  amountInr === String(amt)
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                ₹{amt.toLocaleString("en-IN")}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Payment Note (optional)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={80}
              placeholder="e.g. Dinner split, rent..."
              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="px-5 py-3 rounded-xl border border-slate-300 text-sm font-medium inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
            <button
              type="button"
              onClick={goToStep3}
              className="flex-1 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold flex items-center justify-center gap-2"
            >
              Review Payment
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3 — REVIEW */}
      {step === 3 && wallet && parsedPaise !== null && (
        <div className="bg-white border border-slate-200/80 rounded-2xl p-6 space-y-5">
          <div className="text-center py-3 border-b border-slate-100">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              You are paying
            </div>
            <div className="text-4xl font-bold text-slate-900 mt-1 tabular-nums">
              {formatInrFromPaise(parsedPaise)}
            </div>
            {description && <div className="text-xs text-slate-600 mt-1.5">&ldquo;{description}&rdquo;</div>}
          </div>

          <dl className="space-y-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500">From (Sender)</dt>
              <dd className="font-semibold text-slate-900">
                {user?.fullName ?? "You"} • #{wallet.id}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">To (Recipient)</dt>
              <dd className="font-semibold text-slate-900">
                {recipientLabel} • #{parsedDest}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Payment Mode</dt>
              <dd className="text-slate-700">Simulated Internal INR Transfer</dd>
            </div>
            <div className="flex justify-between items-center gap-2">
              <dt className="text-slate-500">Idempotency Key</dt>
              <dd className="font-mono text-[11px] text-slate-600 truncate max-w-[200px]">
                {idempotencyKey}
              </dd>
            </div>
          </dl>

          <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-100 text-xs text-emerald-800 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            Atomic debit/credit with pessimistic wallet locks and double-entry ledger.
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setStep(2)}
              disabled={submitting}
              className="px-5 py-3 rounded-xl border border-slate-300 text-sm font-medium"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmPay()}
              disabled={submitting}
              className="flex-1 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-60"
            >
              {submitting ? "Processing Payment..." : `Confirm & Pay ${formatInrFromPaise(parsedPaise)}`}
            </button>
          </div>
        </div>
      )}

      {/* STEP 4 — SUCCESS / FAILURE RECEIPT */}
      {step === 4 && (
        <div className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-8 space-y-6 text-center">
          {result ? (
            <>
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900">Payment Successful</h2>
                <div className="text-3xl font-bold tabular-nums text-emerald-700 mt-1">
                  {formatInrFromPaise(result.amountPaise)}
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Paid to {recipientLabel || `Wallet #${result.destinationWalletId}`}
                </p>
              </div>
              <dl className="text-left bg-slate-50 rounded-2xl p-4 space-y-2.5 text-sm border border-slate-100">
                <div className="flex justify-between items-center gap-2">
                  <dt className="text-slate-500">Reference</dt>
                  <dd className="flex items-center gap-1.5 font-mono text-xs text-slate-800">
                    <span>{result.transactionReference.slice(0, 18)}...</span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(result.transactionReference);
                        toast("Reference copied!", "success");
                      }}
                      aria-label="Copy reference"
                    >
                      <Copy className="w-3.5 h-3.5 text-slate-500 hover:text-slate-900" />
                    </button>
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Status</dt>
                  <dd><StatusBadge status={result.status} /></dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Timestamp</dt>
                  <dd className="text-slate-700 text-xs">{formatDateTime(result.completedAt ?? result.createdAt)}</dd>
                </div>
                {description && (
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Note</dt>
                    <dd className="text-slate-700 text-xs">{description}</dd>
                  </div>
                )}
              </dl>
              <div className="flex flex-wrap gap-3 justify-center">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold hover:bg-slate-50"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Receipt
                </button>
                <button
                  type="button"
                  onClick={resetFlow}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-800 text-xs font-semibold hover:bg-slate-200"
                >
                  Send Another
                </button>
                <Link
                  href="/dashboard"
                  className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
                >
                  Back to Home
                </Link>
              </div>
            </>
          ) : (
            <>
              <div className="w-16 h-16 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
                <AlertCircle className="w-9 h-9" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900">Payment Not Completed</h2>
                <p className="text-sm text-rose-700 mt-1">{failedMessage ?? "Something went wrong."}</p>
              </div>
              <div className="flex gap-3 justify-center">
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-semibold"
                >
                  Retry Safely
                </button>
                <Link
                  href="/dashboard"
                  className="px-5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold"
                >
                  Back to Home
                </Link>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function TransferPage() {
  return (
    <CustomerShell>
      <Suspense fallback={<div className="text-sm text-slate-500 p-8 text-center">Loading payments...</div>}>
        <TransferFlow />
      </Suspense>
    </CustomerShell>
  );
}
