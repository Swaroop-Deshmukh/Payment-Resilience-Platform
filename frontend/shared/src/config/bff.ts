export const CUSTOMER_SESSION_COOKIE = "prp_customer_session";
export const ADMIN_SESSION_COOKIE = "prp_admin_session";

export function getBackendBaseUrl(): string {
  return process.env.BACKEND_API_URL ?? "http://localhost:8080";
}
