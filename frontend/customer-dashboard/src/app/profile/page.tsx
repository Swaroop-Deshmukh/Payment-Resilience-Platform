"use client";

import { useEffect, useState } from "react";
import { formatDateTime, type UserResponse } from "@payment-platform/shared";
import { CustomerShell } from "@/components/CustomerShell";

export default function ProfilePage() {
  const [user, setUser] = useState<UserResponse | null>(null);

  useEffect(() => {
    fetch("/api/session/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: UserResponse | null) => setUser(data))
      .catch(() => null);
  }, []);

  return (
    <CustomerShell>
      <div className="max-w-lg space-y-6">
        <h1 className="text-2xl font-semibold text-slate-900">Profile</h1>
        {user && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Full Name</span>
              <span className="font-medium">{user.fullName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Email</span>
              <span className="font-medium">{user.email}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Role</span>
              <span className="font-medium">{user.role}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Status</span>
              <span className="font-medium">{user.status}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Member Since</span>
              <span>{formatDateTime(user.createdAt)}</span>
            </div>
          </div>
        )}
      </div>
    </CustomerShell>
  );
}
