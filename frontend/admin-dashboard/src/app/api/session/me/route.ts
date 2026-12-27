import { NextRequest, NextResponse } from "next/server";
import { ADMIN_SESSION_COOKIE, getBackendBaseUrl, type UserResponse } from "@payment-platform/shared";

export async function GET(req: NextRequest) {
  const token = req.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ status: 401, error: "Unauthorized", message: "Not signed in" }, { status: 401 });
  }

  const backendRes = await fetch(`${getBackendBaseUrl()}/api/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });

  const data = await backendRes.json().catch(() => ({}));
  if (!backendRes.ok) {
    return NextResponse.json(data, { status: backendRes.status });
  }

  const user = data as UserResponse;
  if (user.role !== "ADMIN") {
    return NextResponse.json({ status: 403, error: "Forbidden", message: "ADMIN role required" }, { status: 403 });
  }

  return NextResponse.json(user, { status: 200 });
}
