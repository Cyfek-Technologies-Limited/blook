import { env } from "./env";

function normalizeBaseUrl(raw: string | undefined) {
  const value = raw?.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password || url.search || url.hash) return null;
    return `${url.origin}${url.pathname}`.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

// The S3 API endpoint is authenticated and never serves objects publicly, so it cannot be a bucket's public URL.
const R2_S3_API_HOST = /\.r2\.cloudflarestorage\.com$/i;

/** Public base URL of the Cloudflare R2 bucket, normalized without a trailing slash. */
export function r2PublicBaseUrl() {
  const base = normalizeBaseUrl(env.CLOUDFLARE_R2_PUBLIC_URL);
  if (!base) return null;
  return R2_S3_API_HOST.test(new URL(base).hostname) ? null : base;
}

/** True only for URLs that point inside the app's own Cloudflare R2 public bucket. */
export function isManagedMediaUrl(value: string) {
  const base = r2PublicBaseUrl();
  if (!base) return false;
  try {
    const candidate = new URL(value);
    const baseUrl = new URL(base);
    if (candidate.origin !== baseUrl.origin) return false;
    const basePath = baseUrl.pathname.replace(/\/+$/, "");
    return basePath === "" || candidate.pathname.startsWith(`${basePath}/`);
  } catch {
    return false;
  }
}
