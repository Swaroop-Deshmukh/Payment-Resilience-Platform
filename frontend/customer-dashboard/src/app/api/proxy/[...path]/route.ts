import { NextRequest, NextResponse } from "next/server";
import { CUSTOMER_SESSION_COOKIE, getBackendBaseUrl } from "@payment-platform/shared";

const ALLOWED_PREFIXES = new Set([
  "wallets",
  "transfers",
  "transactions",
  "auth",
  "beneficiaries",
  "notifications",
]);

async function proxyRequest(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    const origin = req.headers.get("origin");
    const host = req.headers.get("host");
    if (origin && host) {
      const originHost = new URL(origin).host;
      if (originHost !== host) {
        return NextResponse.json({ status: 403, error: "Forbidden", message: "CSRF origin mismatch" }, { status: 403 });
      }
    }
  }

  const token = req.cookies.get(CUSTOMER_SESSION_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ status: 401, error: "Unauthorized", message: "Not signed in" }, { status: 401 });
  }

  const { path } = await context.params;
  const firstSegment = path[0] ?? "";
  if (!ALLOWED_PREFIXES.has(firstSegment) || path.some((p) => p === ".." || p.includes("\\"))) {
    return NextResponse.json({ status: 403, error: "Forbidden", message: "Disallowed API path" }, { status: 403 });
  }

  const targetPath = path.join("/");
  const search = req.nextUrl.search;
  const url = `${getBackendBaseUrl()}/api/${targetPath}${search}`;

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };

  const idempotencyKey = req.headers.get("Idempotency-Key");
  if (idempotencyKey) {
    headers["Idempotency-Key"] = idempotencyKey;
  }

  let body: string | undefined;
  if (req.method !== "GET" && req.method !== "HEAD") {
    headers["Content-Type"] = "application/json";
    body = await req.text();
  }

  try {
    const backendRes = await fetch(url, {
      method: req.method,
      headers,
      body: body && body.length > 0 ? body : undefined,
      cache: "no-store",
    });

    const contentType = backendRes.headers.get("content-type") ?? "";
    if (contentType.includes("text/csv")) {
      const csvText = await backendRes.text();
      return new NextResponse(csvText, {
        status: backendRes.status,
        headers: {
          "Content-Type": "text/csv; charset=UTF-8",
          "Content-Disposition": backendRes.headers.get("content-disposition") ?? 'attachment; filename="statement.csv"',
        },
      });
    }

    const data = await backendRes.json().catch(() => ({}));
    return NextResponse.json(data, { status: backendRes.status });
  } catch {
    return NextResponse.json(
      { status: 502, error: "Bad Gateway", message: "Backend service is unreachable" },
      { status: 502 }
    );
  }
}

export const GET = proxyRequest;
export const POST = proxyRequest;
export const PATCH = proxyRequest;
export const DELETE = proxyRequest;
