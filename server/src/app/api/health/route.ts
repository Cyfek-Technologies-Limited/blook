import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api-response";
export const runtime = "nodejs";
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return ok({
      status: "ok",
      database: "connected",
      timestamp: new Date().toISOString(),
    });
  } catch {
    return fail(
      "Backend is running but database is unavailable",
      503,
      "DATABASE_UNAVAILABLE"
    );
  }
}
