import { prisma } from "./prisma";
export async function enforceRateLimit(key: string, limit = 120, windowMs = 60_000) {
  const now = new Date(); const windowStart = new Date(Math.floor(now.getTime() / windowMs) * windowMs);
  const result = await prisma.rateLimit.upsert({ where: { key_windowStart: { key, windowStart } }, create: { key, windowStart, count: 1 }, update: { count: { increment: 1 } } });
  if (result.count > limit) return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((windowStart.getTime() + windowMs - now.getTime()) / 1000)) };
  if (now.getSeconds() === 0) void prisma.rateLimit.deleteMany({ where: { windowStart: { lt: new Date(now.getTime() - 3_600_000) } } }).catch(() => undefined);
  return { allowed: true, retryAfterSeconds: 0 };
}
