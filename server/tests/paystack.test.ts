import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyWebhookSignature } from "../src/lib/paystack";

describe("Paystack webhook signature verification", () => {
  it("verifies a legacy raw-body HMAC and rejects modified payloads", () => {
    const secret = "test-secret"; const body = JSON.stringify({ event: "charge.success", data: { reference: "blook_test" } });
    const signature = createHmac("sha512", secret).update(body).digest("hex");
    expect(signature).toMatch(/^[a-f\d]{128}$/);
    expect(verifyWebhookSignature(body, signature, { legacy: secret, webhook: undefined })).toBe(true);
    expect(verifyWebhookSignature(`${body} `, signature, { legacy: secret, webhook: undefined })).toBe(false);
  });
  it("verifies timestamped webhook signatures and rejects stale delivery timestamps", () => {
    const secret = "webhook-secret"; const body = "{\"event\":\"charge.success\"}"; const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac("sha512", secret).update(`${timestamp}.${body}`).digest("hex");
    expect(verifyWebhookSignature(body, `t=${timestamp},v1=whk_test:${signature}`, { legacy: undefined, webhook: secret })).toBe(true);
    const stale = String(Math.floor(Date.now() / 1000) - 3600);
    const oldSignature = createHmac("sha512", secret).update(`${stale}.${body}`).digest("hex");
    expect(verifyWebhookSignature(body, `t=${stale},v1=whk_test:${oldSignature}`, { legacy: undefined, webhook: secret })).toBe(false);
  });
});
