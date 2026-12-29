"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  BarChart3,
  ClipboardList,
  LogOut,
  Menu,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import type { UserResponse } from "@payment-platform/shared";
import { Skeleton, ToastProvider } from "@/components/ui";

const NAV_ITEMS = [
  { href: "/overview", label: "Overview", icon: BarChart3 },
  { href: "/transactions", label: "Payments", icon: ArrowLeftRight },
  { href: "/users", label: "Customers", icon: Users },
  { href: "/recovery", label: "Resilience", icon: ShieldAlert },
  { href: "/audit-logs", label: "Reports", icon: ClipboardList },
];

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [admin, setAdmin] = useState<UserResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/session/me", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) {
          router.replace("/login");
          return;
        }
        const data = (await res.json()) as UserResponse;
        if (data.role !== "ADMIN") {
          router.replace("/login");
          return;
        }
        if (active) setAdmin(data);
      })
      .catch(() => router.replace("/login"))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  async function handleLogout() {
    await fetch("/api/session/logout", { method: "POST" });
    router.replace("/login");
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-4">
          <Skeleton className="h-8 w-48" />
          <div className="grid grid-cols-2 gap-3">
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
          <Skeleton className="h-40" />
        </div>
      </div>
    );
  }

  if (!admin) return null;

  const initials = admin.fullName
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const currentTitle =
    NAV_ITEMS.find((i) => pathname === i.href || pathname.startsWith(i.href + "/"))?.label ??
    "Operations";

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="px-5 py-5 border-b border-slate-800/80 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold text-sm shadow-sm">
            PR
          </div>
          <div>
            <div className="text-[15px] font-bold tracking-tight text-white leading-tight">
              PayResilient
            </div>
            <div className="text-[10px] font-semibold uppercase tracking-widest text-blue-400">
              Ops Centre
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="md:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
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
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-slate-300 hover:bg-slate-800/70 hover:text-white"
              }`}
            >
              <Icon className="w-[18px] h-[18px]" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mx-3 mb-3 p-3 rounded-xl bg-slate-800/60 border border-slate-700/60 text-[11px] text-slate-300">
        <div className="flex items-center gap-1.5 font-semibold text-emerald-400">
          <ShieldCheck className="w-3.5 h-3.5" />
          RBAC Protected
        </div>
        <p className="mt-1 text-slate-400 leading-relaxed">
          All admin endpoints enforce server-side ADMIN authorization.
        </p>
      </div>

      <div className="p-4 border-t border-slate-800/80">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-slate-700 text-white flex items-center justify-center text-xs font-bold shrink-0">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-white truncate">{admin.fullName}</div>
            <div className="text-[11px] text-slate-400 truncate">{admin.email}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="mt-3 w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-xl transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <ToastProvider>
      <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex">
        {/* Desktop Dark Navy Sidebar — strictly 5 destinations */}
        <aside className="hidden md:flex md:w-64 md:shrink-0 bg-[#0B1120] text-slate-100 flex-col sticky top-0 h-screen border-r border-slate-800">
          {sidebarContent}
        </aside>

        {/* Mobile Drawer */}
        {mobileNavOpen && (
          <div className="md:hidden fixed inset-0 z-50 flex">
            <div
              className="fixed inset-0 bg-slate-900/60"
              onClick={() => setMobileNavOpen(false)}
            />
            <aside className="relative z-10 w-64 bg-[#0B1120] text-slate-100 h-full shadow-2xl">
              {sidebarContent}
            </aside>
          </div>
        )}

        {/* Main Workspace */}
        <div className="flex-1 flex flex-col min-w-0">
          <header className="sticky top-0 z-30 h-14 px-4 md:px-8 bg-white/90 backdrop-blur-md border-b border-slate-200/80 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="md:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
                aria-label="Open navigation"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="text-sm font-semibold text-slate-900 truncate">
                {currentTitle}
              </div>
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-semibold uppercase tracking-wider">
                Simulated Environment
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="hidden sm:inline truncate max-w-[180px]">{admin.email}</span>
              <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
                ADMIN
              </span>
            </div>
          </header>

          <main className="flex-1 p-4 md:p-8 max-w-7xl w-full mx-auto">{children}</main>
        </div>
      </div>
    </ToastProvider>
  );
}
