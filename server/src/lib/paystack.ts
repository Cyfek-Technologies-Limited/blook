import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "./env";
const base = "https://api.paystack.co";
function secret() { if (!env.PAYSTACK_SECRET_KEY) throw new Error("PAYSTACK_SECRET_KEY is not configured"); return env.PAYSTACK_SECRET_KEY; }
async function request<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${base}${path}`, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${secret()}`, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined, cache: "no-store" });
  const payload = await response.json() as { status: boolean; message: string; data: T };
  if (!response.ok || !payload.status) throw new Error(`Paystack request failed: ${payload.message}`);
  return payload.data;
}
export function paymentReference() { return `blook_${Date.now()}_${randomBytes(9).toString("hex")}`; }
export function initializeTransaction(input: { email: string; amount: number; reference: string; callback_url?: string; metadata: Record<string, unknown> }) { return request<{ authorization_url: string; access_code: string; reference: string }>("/transaction/initialize", { ...input, amount: String(input.amount), currency: "NGN" }); }
export function verifyTransaction(reference: string) { return request<{ status: string; reference: string; amount: number; currency: string; paid_at: string; id: number }>(`/transaction/verify/${encodeURIComponent(reference)}`); }
export function refundTransaction(input: { transaction: string; amount: number; reference: string; customer_note?: string; merchant_note?: string }) { return request<{ id: number; status: string; amount: number; reference?: string }>("/refund", input); }
export function verifyWebhookSignature(raw: string, signature: string | null, secrets = { legacy: env.PAYSTACK_SECRET_KEY, webhook: env.PAYSTACK_WEBHOOK_SECRET }) {
  if (!signature) return false;
  const key = signature.startsWith("t=") ? secrets.webhook || secrets.legacy : secrets.legacy;
  if (!key) return false;
  let candidates: string[];
  if (signature.startsWith("t=")) {
    const timestamp = signature.match(/(?:^|,)t=(\d+)/)?.[1];
    candidates = [...signature.matchAll(/(?:^|,)v1=[^:,]+:([a-f\d]{128})/gi)].map((m) => m[1]!);
    if (!timestamp || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
    const expected = createHmac("sha512", key).update(`${timestamp}.${raw}`).digest("hex");
    return candidates.some((candidate) => { try { return timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(candidate, "hex")); } catch { return false; } });
  }
  const expected = createHmac("sha512", key).update(raw).digest("hex");
  try { return timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(signature, "hex")); } catch { return false; }
}
