import { describe, expect, it, vi } from "vitest";

async function loadHelper(publicUrl: string) {
  vi.resetModules();
  vi.stubEnv("CLOUDFLARE_R2_PUBLIC_URL", publicUrl);
  return import("../src/lib/media-url");
}

describe("Cloudflare R2 public media URLs", () => {
  it("normalizes an r2.dev public URL and matches objects under it", async () => {
    const { r2PublicBaseUrl, isManagedMediaUrl } = await loadHelper("https://pub-abc123.r2.dev/");
    expect(r2PublicBaseUrl()).toBe("https://pub-abc123.r2.dev");
    expect(isManagedMediaUrl("https://pub-abc123.r2.dev/post/user-1/file.png")).toBe(true);
    expect(isManagedMediaUrl("https://pub-abc123.r2.dev.evil.test/post/file.png")).toBe(false);
    expect(isManagedMediaUrl("https://example.com/post/file.png")).toBe(false);
  });

  it("accepts a custom domain public URL", async () => {
    const { r2PublicBaseUrl, isManagedMediaUrl } = await loadHelper("https://media.blook.cyfek.com");
    expect(r2PublicBaseUrl()).toBe("https://media.blook.cyfek.com");
    expect(isManagedMediaUrl("https://media.blook.cyfek.com/avatar/user-1/file.webp")).toBe(true);
  });

  it("rejects the authenticated S3 API endpoint as the public URL", async () => {
    const { r2PublicBaseUrl, isManagedMediaUrl } = await loadHelper("https://802ad7ac4175da652a1b7cea0a486db5.r2.cloudflarestorage.com");
    expect(r2PublicBaseUrl()).toBeNull();
    expect(isManagedMediaUrl("https://802ad7ac4175da652a1b7cea0a486db5.r2.cloudflarestorage.com/avatar/file.png")).toBe(false);
  });

  it("rejects missing or non-HTTP public URLs", async () => {
    const { r2PublicBaseUrl } = await loadHelper("");
    expect(r2PublicBaseUrl()).toBeNull();
    const invalid = await loadHelper("ftp://media.blook.cyfek.com");
    expect(invalid.r2PublicBaseUrl()).toBeNull();
  });
});
