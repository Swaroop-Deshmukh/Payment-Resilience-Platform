import { NextRequest, NextResponse } from "next/server";
import { CUSTOMER_SESSION_COOKIE, getBackendBaseUrl } from "@payment-platform/shared";

export async function GET(req: NextRequest) {
  const token = req.cookies.get(CUSTOMER_SESSION_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ status: 401, error: "Unauthorized", message: "Not signed in" }, { status: 401 });
  }

  const backendRes = await fetch(`${getBackendBaseUrl()}/api/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });

  const data = await backendRes.json().catch(() => ({}));
  return NextResponse.json(data, { status: backendRes.status });
}
