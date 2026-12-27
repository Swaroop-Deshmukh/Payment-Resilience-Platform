import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  getBackendBaseUrl,
  loginSchema,
  type AuthResponse,
} from "@payment-platform/shared";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { status: 400, error: "Validation Failed", message: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 }
    );
  }

  const backendRes = await fetch(`${getBackendBaseUrl()}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(parsed.data),
  });

  const data = await backendRes.json().catch(() => ({}));
  if (!backendRes.ok) {
    return NextResponse.json(data, { status: backendRes.status });
  }

  const auth = data as AuthResponse;
  if (auth.role !== "ADMIN") {
    return NextResponse.json(
      { status: 403, error: "Forbidden", message: "ADMIN role is required for the Operations Portal" },
      { status: 403 }
    );
  }

  const response = NextResponse.json({
    userId: auth.userId,
    fullName: auth.fullName,
    email: auth.email,
    role: auth.role,
  });

  response.cookies.set(ADMIN_SESSION_COOKIE, auth.accessToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60,
  });

  return response;
}
