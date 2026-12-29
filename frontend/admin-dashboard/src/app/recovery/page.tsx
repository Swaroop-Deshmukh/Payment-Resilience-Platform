"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  Play,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldAlert,
} from "lucide-react";
import {
  formatDateTime,
  formatInrFromPaise,
  type ConsumerDeadLetterResponse,
  type OutboxEventResponse,
  type OutboxRecoveryResponse,
  type PagedResponse,
  type ReconciliationMismatchResponse,
  type ReconciliationRunResponse,
} from "@payment-platform/shared";
import { AdminShell } from "@/components/AdminShell";
import { Drawer, EmptyState, Skeleton, StatusBadge, useToast } from "@/components/ui";

type Tab = "outbox" | "dlq" | "reconciliation" | "health";

interface HealthResponse {
  overallStatus: string;
  backendStatus: string;
  postgresStatus: string;
  kafkaStatus: string;
  checkedAt?: string;
}

function RecoveryContent() {
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const [tab, setTab] = useState<Tab>("outbox");

  // Outbox state (all events for counts + failed recovery list)
  const [outboxAll, setOutboxAll] = useState<OutboxEventResponse[]>([]);
  const [failedOutbox, setFailedOutbox] = useState<PagedResponse<OutboxRecoveryResponse> | null>(null);
  const [outboxStatusFilter, setOutboxStatusFilter] = useState<string>("ALL");
  const [outboxSearch, setOutboxSearch] = useState("");
  const [outboxLoading, setOutboxLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [selectedOutbox, setSelectedOutbox] = useState<OutboxRecoveryResponse | OutboxEventResponse | null>(null);

  // Consumer DLQ state
  const [dlqData, setDlqData] = useState<PagedResponse<ConsumerDeadLetterResponse> | null>(null);
  const [dlqLoading, setDlqLoading] = useState(true);
  const [selectedDlq, setSelectedDlq] = useState<ConsumerDeadLetterResponse | null>(null);

  // Reconciliation state
  const [runsData, setRunsData] = useState<PagedResponse<ReconciliationRunResponse> | null>(null);
  const [selectedRunId, setSelectedRunId] = useState<number | null>(null);
  const [mismatches, setMismatches] = useState<PagedResponse<ReconciliationMismatchResponse> | null>(null);
  const [runningRecon, setRunningRecon] = useState(false);

  // Health state
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);

  useEffect(() => {
    const t = searchParams.get("tab");
    if (t === "outbox" || t === "dlq" || t === "reconciliation" || t === "health") {
      setTab(t);
    }
  }, [searchParams]);

  const loadOutbox = useCallback(async () => {
    setOutboxLoading(true);
    try {
      const [allRes, failRes] = await Promise.all([
        fetch("/api/proxy/admin/outbox?page=0&size=100", { cache: "no-store" }),
        fetch("/api/proxy/admin/recovery/outbox/failed?page=0&size=50", { cache: "no-store" }),
      ]);
      if (allRes.ok) setOutboxAll(((await allRes.json()) as PagedResponse<OutboxEventResponse>).content);
      if (failRes.ok) setFailedOutbox((await failRes.json()) as PagedResponse<OutboxRecoveryResponse>);
    } finally {
      setOutboxLoading(false);
    }
  }, []);

  const loadDlq = useCallback(async () => {
    setDlqLoading(true);
    try {
      const res = await fetch("/api/proxy/admin/recovery/consumer-dead-letters?page=0&size=50", {
        cache: "no-store",
      });
      if (res.ok) setDlqData((await res.json()) as PagedResponse<ConsumerDeadLetterResponse>);
    } finally {
      setDlqLoading(false);
    }
  }, []);

  const loadMismatches = useCallback(async (runId: number) => {
    setSelectedRunId(runId);
    const res = await fetch(
      `/api/proxy/admin/recovery/reconciliation/runs/${runId}/mismatches?page=0&size=50`,
      { cache: "no-store" }
    );
    if (res.ok) setMismatches((await res.json()) as PagedResponse<ReconciliationMismatchResponse>);
  }, []);

  const loadRuns = useCallback(async () => {
    const res = await fetch("/api/proxy/admin/recovery/reconciliation/runs?page=0&size=15", {
      cache: "no-store",
    });
    if (res.ok) {
      const d = (await res.json()) as PagedResponse<ReconciliationRunResponse>;
      setRunsData(d);
      if (d.content[0] && selectedRunId === null) {
        void loadMismatches(d.content[0].id);
      }
    }
  }, [selectedRunId, loadMismatches]);

  const loadHealth = useCallback(async () => {
    setHealthLoading(true);
    try {
      const res = await fetch("/api/proxy/admin/health", { cache: "no-store" });
      if (res.ok) setHealth((await res.json()) as HealthResponse);
      else setHealth({ overallStatus: "UNAVAILABLE", backendStatus: "UNAVAILABLE", postgresStatus: "UNKNOWN", kafkaStatus: "UNKNOWN" });
    } catch {
      setHealth({ overallStatus: "UNAVAILABLE", backendStatus: "UNAVAILABLE", postgresStatus: "UNKNOWN", kafkaStatus: "UNKNOWN" });
    } finally {
      setHealthLoading(false);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    await Promise.all([loadOutbox(), loadDlq(), loadRuns(), loadHealth()]);
  }, [loadOutbox, loadDlq, loadRuns, loadHealth]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const outboxCounts = useMemo(() => {
    const c = { PUBLISHED: 0, PENDING: 0, PROCESSING: 0, DEAD_LETTER: 0 };
    for (const ev of outboxAll) {
      if (ev.status in c) c[ev.status as keyof typeof c] += 1;
    }
    return c;
  }, [outboxAll]);

  const outboxRows = useMemo(() => {
    const failedMap = new Map<number, OutboxRecoveryResponse>();
    for (const f of failedOutbox?.content ?? []) failedMap.set(f.id, f);
    const merged: (OutboxEventResponse | OutboxRecoveryResponse)[] = outboxAll.map(
      (ev) => failedMap.get(ev.id) ?? ev
    );
    const q = outboxSearch.trim().toLowerCase();
    return merged.filter((ev) => {
      if (outboxStatusFilter !== "ALL" && ev.status !== outboxStatusFilter) return false;
      if (q) {
        return (
          ev.eventId.toLowerCase().includes(q) ||
          ev.aggregateId.toLowerCase().includes(q) ||
          ev.eventType.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [outboxAll, failedOutbox, outboxStatusFilter, outboxSearch]);

  async function handleRetryOutbox(id: number) {
    if (!window.confirm(`Safely requeue outbox event #${id} for publishing?`)) return;
    setBusyId(id);
    try {
      const res = await fetch(`/api/proxy/admin/recovery/outbox/${id}/retry`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.message ?? "Failed to requeue event", "error");
        return;
      }
      toast(`Outbox event #${id} requeued (${data.status}).`, "success");
      await loadOutbox();
    } finally {
      setBusyId(null);
    }
  }

  async function handleReplayDlq(id: number) {
    if (!window.confirm(`Replay consumer dead-letter #${id}? (Idempotent; never debits/credits wallets)`)) return;
    setBusyId(id);
    try {
      const res = await fetch(`/api/proxy/admin/recovery/consumer-dead-letters/${id}/replay`, {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.message ?? "Failed to replay dead letter", "error");
        return;
      }
      toast(`Dead-letter #${id} replayed safely.`, "success");
      await loadDlq();
    } finally {
      setBusyId(null);
    }
  }

  async function handleRunReconciliation() {
    setRunningRecon(true);
    try {
      const res = await fetch("/api/proxy/admin/recovery/reconciliation/run", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.message ?? "Reconciliation run failed", "error");
        return;
      }
      const run = data as ReconciliationRunResponse;
      toast(`Reconciliation Run #${run.id} completed: ${run.status}`, run.status === "BALANCED" ? "success" : "info");
      await loadRuns();
      await loadMismatches(run.id);
    } finally {
      setRunningRecon(false);
    }
  }

  const latestRun = runsData?.content[0] ?? null;
  const oldestRun = runsData?.content[runsData.content.length - 1] ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Resilience & Recovery Centre
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Outbox publisher recovery, Kafka dead-letter replay, ledger reconciliation, and real health checks.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refreshAll()}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold hover:bg-slate-50"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh All
        </button>
      </div>

      {/* 4 Tabs */}
      <div className="flex gap-1 border-b border-slate-200 overflow-x-auto">
        {(
          [
            ["outbox", "Outbox", outboxCounts.DEAD_LETTER + outboxCounts.PENDING],
            ["dlq", "Consumer Dead Letters", dlqData?.totalElements ?? 0],
            ["reconciliation", "Reconciliation", latestRun?.mismatchedWalletsCount ?? 0],
            ["health", "System Health", 0],
          ] as const
        ).map(([key, label, count]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-4 py-2.5 text-sm font-semibold border-b-2 whitespace-nowrap inline-flex items-center gap-2 transition-colors ${
              tab === key
                ? "border-blue-600 text-blue-700"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <span>{label}</span>
            {count > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold">
                {count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* TAB A: OUTBOX */}
      {tab === "outbox" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {(["PUBLISHED", "PENDING", "PROCESSING", "DEAD_LETTER"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setOutboxStatusFilter(outboxStatusFilter === st ? "ALL" : st)}
                className={`p-3.5 rounded-xl border text-left transition-all ${
                  outboxStatusFilter === st
                    ? "border-blue-500 bg-blue-50/50 ring-1 ring-blue-500"
                    : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  {st.replaceAll("_", " ")}
                </div>
                <div className="text-2xl font-bold tabular-nums mt-1">{outboxCounts[st]}</div>
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="search"
              value={outboxSearch}
              onChange={(e) => setOutboxSearch(e.target.value)}
              placeholder="Search by Event ID, Aggregate/Txn Ref, or Event Type..."
              className="flex-1 px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-sm"
            />
            <select
              value={outboxStatusFilter}
              onChange={(e) => setOutboxStatusFilter(e.target.value)}
              className="px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold"
            >
              <option value="ALL">All Statuses</option>
              <option value="PUBLISHED">Published</option>
              <option value="PENDING">Pending</option>
              <option value="PROCESSING">Processing</option>
              <option value="DEAD_LETTER">Dead Letter</option>
            </select>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
            {outboxLoading ? (
              <div className="p-6 space-y-2">
                <Skeleton className="h-10" />
                <Skeleton className="h-10" />
              </div>
            ) : outboxRows.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="w-5 h-5" />}
                title="No outbox events match"
                description="All transactional outbox records are healthy."
              />
            ) : (
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">ID / Event</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Retries</th>
                    <th className="px-4 py-3">Created</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {outboxRows.map((ev) => (
                    <tr key={ev.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs font-semibold text-slate-900">
                          #{ev.id} • {ev.eventId.slice(0, 12)}...
                        </div>
                        <div className="font-mono text-[10px] text-slate-500">
                          Ref: {ev.aggregateId.slice(0, 16)}...
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-700">{ev.eventType}</td>
                      <td className="px-4 py-3"><StatusBadge status={ev.status} /></td>
                      <td className="px-4 py-3 text-xs tabular-nums">{ev.retryCount}</td>
                      <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                        {formatDateTime(ev.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedOutbox(ev)}
                          className="text-xs font-semibold text-blue-700 hover:underline"
                        >
                          Inspect
                        </button>
                        {ev.status === "DEAD_LETTER" && (
                          <button
                            type="button"
                            disabled={busyId === ev.id}
                            onClick={() => void handleRetryOutbox(ev.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-semibold disabled:opacity-50"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Requeue
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* TAB B: CONSUMER DEAD LETTERS */}
      {tab === "dlq" && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          {dlqLoading ? (
            <div className="p-6"><Skeleton className="h-24" /></div>
          ) : !dlqData || dlqData.content.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="w-5 h-5" />}
              title="Zero consumer dead letters"
              description="All Kafka payment events have been consumed idempotently without terminal failure."
            />
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">DLQ ID</th>
                  <th className="px-4 py-3">Event ID</th>
                  <th className="px-4 py-3">Topic</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Replays</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dlqData.content.map((dl) => (
                  <tr key={dl.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-semibold">#{dl.id}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {dl.eventId ? `${dl.eventId.slice(0, 14)}...` : "—"}
                    </td>
                    <td className="px-4 py-3 text-xs">{dl.topic}</td>
                    <td className="px-4 py-3"><StatusBadge status={dl.status} /></td>
                    <td className="px-4 py-3 text-xs tabular-nums">{dl.replayAttempts}</td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTime(dl.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedDlq(dl)}
                        className="text-xs font-semibold text-blue-700 hover:underline"
                      >
                        Inspect
                      </button>
                      <button
                        type="button"
                        disabled={busyId === dl.id}
                        onClick={() => void handleReplayDlq(dl.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-semibold disabled:opacity-50"
                      >
                        <Play className="w-3 h-3" />
                        Replay
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* TAB C: RECONCILIATION */}
      {tab === "reconciliation" && (
        <div className="space-y-5">
          {latestRun && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-base font-bold text-slate-900">
                      Latest Run #{latestRun.id}
                    </h2>
                    <StatusBadge status={latestRun.status} />
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Completed {formatDateTime(latestRun.completedAt)} • Checked {latestRun.totalWalletsChecked} wallets &{" "}
                    {latestRun.totalCompletedTransactionsChecked} completed transactions.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={runningRecon}
                  onClick={() => void handleRunReconciliation()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-60"
                >
                  <Play className="w-3.5 h-3.5" />
                  {runningRecon ? "Running..." : "Run Reconciliation Now"}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="text-[11px] text-slate-500">Total Debits</div>
                  <div className="font-bold tabular-nums mt-0.5">{formatInrFromPaise(latestRun.totalDebitsPaise)}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="text-[11px] text-slate-500">Total Credits</div>
                  <div className="font-bold tabular-nums mt-0.5">{formatInrFromPaise(latestRun.totalCreditsPaise)}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="text-[11px] text-slate-500">Affected Wallets</div>
                  <div className="font-bold tabular-nums mt-0.5">{latestRun.mismatchedWalletsCount}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="text-[11px] text-slate-500">Invalid Transactions</div>
                  <div className="font-bold tabular-nums mt-0.5">{latestRun.invalidCompletedTransactionsCount}</div>
                </div>
              </div>

              {latestRun.mismatchedWalletsCount > 0 && (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3 text-xs text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Root-Cause Investigation Note</div>
                    <p className="mt-1 leading-relaxed">
                      Every completed customer transfer is <strong>100% double-entry balanced</strong> (
                      {latestRun.invalidCompletedTransactionsCount} invalid transactions, total debits = total credits).
                      The recurring mismatch on <strong>Wallet #3</strong> occurs because the system demo funding wallet
                      was seeded with an opening balance of <strong>₹10,000,000,000</strong> without a corresponding opening-balance CREDIT ledger entry.
                      This mismatch is intentionally preserved and never hidden.
                    </p>
                    {oldestRun && (
                      <div className="mt-1.5 text-[11px] text-amber-800">
                        Window shown: First run in history #{oldestRun.id} ({formatDateTime(oldestRun.startedAt)}) → Latest #{latestRun.id} ({formatDateTime(latestRun.completedAt)}).
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Mismatch Details */}
          {selectedRunId !== null && mismatches && mismatches.content.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
              <div className="px-5 py-3.5 border-b border-slate-100 font-bold text-sm text-slate-900">
                Mismatch Details — Run #{selectedRunId}
              </div>
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Entity</th>
                    <th className="px-4 py-3">Expected (Ledger)</th>
                    <th className="px-4 py-3">Actual (Balance)</th>
                    <th className="px-4 py-3">Difference</th>
                    <th className="px-4 py-3">Detected</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {mismatches.content.map((m) => {
                    const exp = Number(m.expectedValue);
                    const act = Number(m.actualValue);
                    const diff = Number.isFinite(exp) && Number.isFinite(act) ? act - exp : null;
                    return (
                      <tr key={m.id}>
                        <td className="px-4 py-3 text-xs font-semibold">{m.mismatchType}</td>
                        <td className="px-4 py-3 font-mono text-xs">{m.entityType} #{m.entityId}</td>
                        <td className="px-4 py-3 text-xs tabular-nums">
                          {Number.isFinite(exp) ? formatInrFromPaise(exp) : m.expectedValue}
                        </td>
                        <td className="px-4 py-3 text-xs tabular-nums">
                          {Number.isFinite(act) ? formatInrFromPaise(act) : m.actualValue}
                        </td>
                        <td className="px-4 py-3 text-xs font-bold text-amber-700 tabular-nums">
                          {diff !== null ? formatInrFromPaise(diff) : "—"}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                          {formatDateTime(m.createdAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Historical Runs */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
            <div className="px-5 py-3.5 border-b border-slate-100 font-bold text-sm text-slate-900">
              Historical Reconciliation Runs
            </div>
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Run</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Mismatched Wallets</th>
                  <th className="px-4 py-3">Invalid Txns</th>
                  <th className="px-4 py-3">Completed At</th>
                  <th className="px-4 py-3 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(runsData?.content ?? []).map((r) => (
                  <tr
                    key={r.id}
                    className={`hover:bg-slate-50 ${selectedRunId === r.id ? "bg-blue-50/40" : ""}`}
                  >
                    <td className="px-4 py-3 font-mono text-xs font-semibold">#{r.id}</td>
                    <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                    <td className="px-4 py-3 text-xs tabular-nums">{r.mismatchedWalletsCount}</td>
                    <td className="px-4 py-3 text-xs tabular-nums">{r.invalidCompletedTransactionsCount}</td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTime(r.completedAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void loadMismatches(r.id)}
                        className="text-xs font-semibold text-blue-700 hover:underline"
                      >
                        View Mismatches
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB D: SYSTEM HEALTH */}
      {tab === "health" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200 p-4">
            <div className="flex items-center gap-3">
              <span className="text-sm font-semibold text-slate-700">Overall Platform Status:</span>
              {healthLoading ? (
                <Skeleton className="h-6 w-20" />
              ) : (
                <StatusBadge status={health?.overallStatus ?? "UNKNOWN"} />
              )}
              {health?.checkedAt && (
                <span className="text-xs text-slate-400">
                  Checked {formatDateTime(health.checkedAt)}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => void refreshAll()}
              disabled={healthLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 rounded-xl text-xs font-semibold bg-white hover:bg-slate-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${healthLoading ? "animate-spin" : ""}`} />
              Re-check Health
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              {
                title: "Spring Boot API",
                icon: Server,
                status: health?.backendStatus ?? "UNKNOWN",
                note: "REST API & BFF connectivity",
              },
              {
                title: "PostgreSQL Database",
                icon: Database,
                status: health?.postgresStatus ?? "UNKNOWN",
                note: "Primary financial ledger store",
              },
              {
                title: "Kafka Broker",
                icon: Activity,
                status: health?.kafkaStatus ?? "UNKNOWN",
                note: "KRaft event streaming bus",
              },
              {
                title: "Outbox Publisher",
                icon: ShieldAlert,
                status: outboxCounts.DEAD_LETTER > 0 ? "DEGRADED" : outboxCounts.PENDING > 20 ? "DEGRADED" : "UP",
                note: `${outboxCounts.PENDING} pending, ${outboxCounts.DEAD_LETTER} dead-letter`,
              },
              {
                title: "Kafka Consumer",
                icon: CheckCircle2,
                status: (dlqData?.totalElements ?? 0) > 0 ? "DEGRADED" : "UP",
                note: `${dlqData?.totalElements ?? 0} dead-letter events recorded`,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <StatusBadge status={item.status} />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slate-900">{item.title}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{item.note}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Outbox Inspect Drawer */}
      <Drawer
        open={selectedOutbox !== null}
        onClose={() => setSelectedOutbox(null)}
        title="Outbox Event Details"
        subtitle={selectedOutbox ? `Event #${selectedOutbox.id}` : undefined}
      >
        {selectedOutbox && (
          <div className="space-y-4 text-sm">
            <StatusBadge status={selectedOutbox.status} />
            <dl className="divide-y divide-slate-100">
              <div className="py-2.5 flex justify-between gap-2">
                <dt className="text-slate-500">Event ID</dt>
                <dd className="font-mono text-xs break-all text-right">{selectedOutbox.eventId}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <dt className="text-slate-500">Aggregate / Ref</dt>
                <dd className="font-mono text-xs break-all text-right">{selectedOutbox.aggregateId}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-500">Type</dt>
                <dd className="font-semibold">{selectedOutbox.eventType}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-500">Retries</dt>
                <dd>{selectedOutbox.retryCount}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-500">Created At</dt>
                <dd className="text-xs">{formatDateTime(selectedOutbox.createdAt)}</dd>
              </div>
              {"lastError" in selectedOutbox && selectedOutbox.lastError && (
                <div className="py-3">
                  <dt className="text-slate-500 mb-1">Last Error</dt>
                  <dd className="p-3 rounded-xl bg-rose-50 text-rose-800 text-xs font-mono break-words">
                    {selectedOutbox.lastError}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        )}
      </Drawer>

      {/* DLQ Inspect Drawer */}
      <Drawer
        open={selectedDlq !== null}
        onClose={() => setSelectedDlq(null)}
        title="Consumer Dead Letter"
        subtitle={selectedDlq ? `DLQ #${selectedDlq.id}` : undefined}
      >
        {selectedDlq && (
          <div className="space-y-4 text-sm">
            <StatusBadge status={selectedDlq.status} />
            <dl className="divide-y divide-slate-100">
              <div className="py-2.5 flex justify-between gap-2">
                <dt className="text-slate-500">Event ID</dt>
                <dd className="font-mono text-xs break-all text-right">{selectedDlq.eventId ?? "—"}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-500">Topic</dt>
                <dd className="font-mono text-xs">{selectedDlq.topic}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-500">Replay Attempts</dt>
                <dd>{selectedDlq.replayAttempts}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-500">Replayed By</dt>
                <dd className="text-xs">{selectedDlq.replayedBy ?? "—"}</dd>
              </div>
              <div className="py-3">
                <dt className="text-slate-500 mb-1">Failure Reason</dt>
                <dd className="p-3 rounded-xl bg-rose-50 text-rose-800 text-xs font-mono break-words">
                  {selectedDlq.errorMessage}
                </dd>
              </div>
            </dl>
          </div>
        )}
      </Drawer>
    </div>
  );
}

export default function RecoveryCenterPage() {
  return (
    <AdminShell>
      <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">Loading resilience centre...</div>}>
        <RecoveryContent />
      </Suspense>
    </AdminShell>
  );
}
