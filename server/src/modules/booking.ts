import { z } from "zod";

export const createBookingSchema = z.object({
  serviceId: z.string().min(1), locationId: z.string().optional(), staffId: z.string().optional(),
  startAt: z.coerce.date(), timezone: z.string().refine((value) => { try { new Intl.DateTimeFormat("en", { timeZone: value }); return true; } catch { return false; } }, "Timezone must be a valid IANA timezone").default("Africa/Lagos"), customerNote: z.string().max(2000).optional(), holdToken: z.string().min(1),
});
export function calculateDeposit(priceKobo: number, percentage: number) {
  if (!Number.isSafeInteger(priceKobo) || priceKobo < 0 || !Number.isInteger(percentage) || percentage < 0 || percentage > 100) throw new RangeError("Invalid price or deposit percentage");
  const deposit = Math.round(priceKobo * percentage / 100);
  return { depositAmount: deposit, balanceAmount: priceKobo - deposit };
}
export function overlaps(a: { startAt: Date; endAt: Date }, b: { startAt: Date; endAt: Date }) { return a.startAt < b.endAt && b.startAt < a.endAt; }
export function slotFitsWorkingHours(startAt: Date, endAt: Date, openTime: string, closeTime: string) {
  const [oh, om] = openTime.split(":").map(Number); const [ch, cm] = closeTime.split(":").map(Number);
  const opening = new Date(startAt); opening.setHours(oh, om, 0, 0);
  const closing = new Date(startAt); closing.setHours(ch, cm, 0, 0);
  return startAt >= opening && endAt <= closing;
}
