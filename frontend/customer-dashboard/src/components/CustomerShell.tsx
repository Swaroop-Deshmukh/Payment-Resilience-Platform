"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  Bell,
  BookOpen,
  CheckCheck,
  Home,
  LogOut,
  ShieldCheck,
  User,
} from "lucide-react";
import {
  formatDateTime,
  type NotificationResponse,
  type PagedResponse,
  type UserResponse,
} from "@payment-platform/shared";
import { Skeleton, ToastProvider } from "@/components/ui";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Home", icon: Home },
  { href: "/transfer", label: "Payments", icon: ArrowLeftRight },
  { href: "/transactions", label: "Passbook", icon: BookOpen },
  { href: "/profile", label: "Profile", icon: User },
];

export function CustomerShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<UserResponse | null>(null);
  const [notifications, setNotifications] = useState<NotificationResponse[]>([]);
  const [bellOpen, setBellOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    const nRes = await fetch("/api/proxy/notifications?page=0&size=8", { cache: "no-store" });
    if (nRes.ok) {
      const nPage = (await nRes.json()) as PagedResponse<NotificationResponse>;
      setNotifications(nPage.content);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/session/me", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) {
          router.replace("/login");
          return;
        }
        const data = (await res.json()) as UserResponse;
        if (active) setUser(data);
        await loadNotifications();
      })
      .catch(() => router.replace("/login"))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [router, loadNotifications]);

  async function handleLogout() {
    await fetch("/api/session/logout", { method: "POST" });
    router.replace("/login");
  }

  async function markRead(id: number) {
    const res = await fetch(`/api/proxy/notifications/${id}/read`, { method: "POST" });
    if (res.ok) {
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F8FC] flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-4">
          <Skeleton className="h-10 w-40" />
          <Skeleton className="h-44 w-full rounded-2xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!user) return null;

  const unreadCount = notifications.filter((n) => !n.read).length;
  const initials = user.fullName
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const firstName = user.fullName.split(" ")[0] ?? user.fullName;

  return (
    <ToastProvider>
      <div className="min-h-screen bg-[#F6F8FC] text-slate-900 flex flex-col md:flex-row">
        {/* Desktop Sidebar — strictly 4 destinations */}
        <aside className="hidden md:flex md:w-64 md:shrink-0 bg-white border-r border-slate-200/80 flex-col sticky top-0 h-screen">
          <div className="px-6 py-5 border-b border-slate-100 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-slate-900 to-blue-700 text-white flex items-center justify-center font-bold text-sm shadow-sm">
              PR
            </div>
            <div>
              <div className="text-[15px] font-bold tracking-tight text-slate-900 leading-tight">
                PayResilient
              </div>
              <div className="text-[10px] font-medium text-blue-700 uppercase tracking-wider">
                Simulated Bank
              </div>
            </div>
          </div>

          <nav className="flex-1 p-3 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || pathname.startsWith(item.href + "/");
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    active
                      ? "bg-slate-900 text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon className="w-[18px] h-[18px]" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="p-4 m-3 rounded-2xl bg-blue-50/70 border border-blue-100 text-xs text-blue-900">
            <div className="flex items-center gap-1.5 font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 text-blue-700" />
              Simulated Funds Only
            </div>
            <p className="mt-1 text-[11px] text-blue-800/80 leading-relaxed">
              Demo INR wallet platform. No real bank or UPI connections.
            </p>
          </div>

          <div className="p-4 border-t border-slate-100">
            <Link href="/profile" className="flex items-center gap-3 group">
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-600 to-slate-900 text-white flex items-center justify-center text-xs font-bold shrink-0">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-slate-900 truncate group-hover:text-blue-700">
                  {user.fullName}
                </div>
                <div className="text-[11px] text-slate-500 truncate">{user.email}</div>
              </div>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-3 w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        </aside>

        {/* Main Column */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Global Top Header */}
          <header className="sticky top-0 z-30 h-16 px-4 md:px-8 bg-white/85 backdrop-blur-md border-b border-slate-200/70 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="md:hidden w-8 h-8 rounded-lg bg-gradient-to-br from-slate-900 to-blue-700 text-white flex items-center justify-center font-bold text-xs shrink-0">
                PR
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 truncate">
                  Welcome back, {firstName}
                </div>
                <div className="hidden sm:block text-[11px] text-slate-500">
                  {new Date().toLocaleDateString("en-IN", {
                    weekday: "long",
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 relative">
              <button
                type="button"
                onClick={() => {
                  const next = !bellOpen;
                  setBellOpen(next);
                  if (next) void loadNotifications();
                }}
                aria-label="Notifications"
                className="relative p-2.5 rounded-xl bg-slate-100/80 hover:bg-slate-200/80 text-slate-700 transition-colors"
              >
                <Bell className="w-[18px] h-[18px]" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              <Link
                href="/profile"
                className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-600 to-slate-900 text-white flex items-center justify-center text-xs font-bold shadow-sm hover:opacity-90"
                title={user.fullName}
              >
                {initials}
              </Link>

              {bellOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setBellOpen(false)} />
                  <div className="fixed sm:absolute right-4 sm:right-0 top-16 sm:top-12 z-50 w-[calc(100vw-2rem)] sm:w-80 bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        Notifications
                      </span>
                      <span className="text-[11px] font-medium text-blue-700">
                        {unreadCount} unread
                      </span>
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                      {notifications.length === 0 ? (
                        <div className="px-4 py-8 text-center text-xs text-slate-500">
                          You are all caught up.
                        </div>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              void markRead(n.id);
                              setBellOpen(false);
                              if (n.type.toLowerCase().includes("transfer") || n.type.toLowerCase().includes("payment")) {
                                router.push("/transactions");
                              }
                            }}
                            className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors ${
                              !n.read ? "bg-blue-50/50" : ""
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="text-xs font-semibold text-slate-900">{n.title}</div>
                              {n.read ? (
                                <CheckCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              ) : (
                                <span className="w-2 h-2 rounded-full bg-blue-600 mt-1 shrink-0" />
                              )}
                            </div>
                            <div className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                              {n.message}
                            </div>
                            <div className="text-[10px] text-slate-400 mt-1">
                              {formatDateTime(n.createdAt)}
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </header>

          <main className="flex-1 p-4 md:p-8 pb-24 md:pb-10 max-w-5xl w-full mx-auto">
            {children}
          </main>
        </div>

        {/* Mobile Bottom Navigation Bar — GPay / PhonePe style, strictly 4 tabs */}
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-2 pb-[env(safe-area-inset-bottom)]">
          <div className="grid grid-cols-4 h-16">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || pathname.startsWith(item.href + "/");
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                    active ? "text-blue-700" : "text-slate-500"
                  }`}
                >
                  <div
                    className={`px-4 py-1 rounded-full transition-colors ${
                      active ? "bg-blue-100 text-blue-700" : ""
                    }`}
                  >
                    <Icon className="w-[18px] h-[18px]" />
                  </div>
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </ToastProvider>
  );
}
