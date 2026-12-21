import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api-response";
export const runtime = "nodejs";
export async function GET(request: Request) {
  if (!env.CRON_SECRET || request.headers.get("authorization") !== `Bearer ${env.CRON_SECRET}`) return fail("Forbidden", 403, "FORBIDDEN");
  const result = await prisma.bookingHold.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  const cutoff = new Date(Date.now() - 15 * 60_000);
  const expiredBookings = await prisma.booking.updateMany({ where: { status: "PENDING_PAYMENT", createdAt: { lt: cutoff }, payments: { none: { status: "SUCCESSFUL" } } }, data: { status: "CANCELLED", cancelledAt: new Date(), cancellationReason: "Payment window expired" } });
  return ok({ expiredHoldsRemoved: result.count, unpaidBookingsCancelled: expiredBookings.count });
}
export const POST = GET;
