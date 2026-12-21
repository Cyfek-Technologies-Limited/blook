import { auth } from "./auth";
import { fail } from "./api-response";
export async function currentUser(request: Request) { return (await auth.api.getSession({ headers: request.headers }))?.user ?? null; }
export async function requireUser(request: Request) {
  const user = await currentUser(request);
  if (!user) return { response: fail("Sign in is required", 401, "UNAUTHENTICATED") } as const;
  return { user } as const;
}
export async function requireAdmin(request: Request) {
  const result = await requireUser(request);
  if ("response" in result) return result;
  if ((result.user as { role?: string }).role !== "ADMIN") return { response: fail("Administrator access is required", 403, "FORBIDDEN") } as const;
  return result;
}
export function cursorPage(url: URL, defaultLimit = 20, maxLimit = 50) {
  const raw = Number(url.searchParams.get("limit") ?? defaultLimit);
  return { take: Number.isFinite(raw) ? Math.max(1, Math.min(maxLimit, Math.floor(raw))) : defaultLimit, cursor: url.searchParams.get("cursor") || undefined };
}
