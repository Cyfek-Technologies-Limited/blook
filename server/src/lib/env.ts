import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().url().optional(), DIRECT_URL: z.string().url().optional(),
  BETTER_AUTH_SECRET: z.string().min(32).optional(), BETTER_AUTH_URL: z.string().url().optional(),
  FRONTEND_URL: z.string().url().default("http://localhost:3000").catch("https://blook.cyfek.com"), CORS_ORIGINS: z.string().default("http://localhost:3000"),
  PAYSTACK_SECRET_KEY: z.string().optional(), PAYSTACK_WEBHOOK_SECRET: z.string().optional(),
  CLOUDINARY_CLOUD_NAME: z.string().optional(), CLOUDINARY_API_KEY: z.string().optional(), CLOUDINARY_API_SECRET: z.string().optional(),
  CLOUDFLARE_R2_ACCOUNT_ID: z.string().optional(), CLOUDFLARE_R2_ACCESS_KEY_ID: z.string().optional(), CLOUDFLARE_R2_SECRET_ACCESS_KEY: z.string().optional(), CLOUDFLARE_R2_BUCKET_NAME: z.string().optional(), CLOUDFLARE_R2_PUBLIC_URL: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().optional(), GOOGLE_CLIENT_SECRET: z.string().optional(), CRON_SECRET: z.string().optional(),
  RESEND_API_KEY: z.string().optional(), AUTH_EMAIL_FROM: z.string().min(3).default("Blook <no-reply@blook.cyfek.com>"),
});
const parsedEnv = schema.parse(process.env);
// Better Auth builds OAuth redirect URIs from BETTER_AUTH_URL. Browsers only reach the auth
// routes through the frontend origin (it proxies /api/auth/*), so in production that URL must
// be the public origin. A localhost value (a copied dev .env) can never serve real callbacks
// and Google rejects it, so ignore it there instead of failing sign-in.
const isLocalUrl = (value: string) => /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(new URL(value).origin);
const publicOrigin = process.env.FRONTEND_URL || "https://blook.cyfek.com";
const configuredAuthUrl = parsedEnv.BETTER_AUTH_URL;
const authUrl = parsedEnv.NODE_ENV === "production" && (!configuredAuthUrl || isLocalUrl(configuredAuthUrl))
  ? publicOrigin
  : configuredAuthUrl ?? "http://localhost:3001";
if (configuredAuthUrl && configuredAuthUrl !== authUrl) {
  console.warn("BETTER_AUTH_URL points to localhost in production; using the public origin instead", { using: authUrl });
}
export const env = { ...parsedEnv, BETTER_AUTH_URL: authUrl };
const developmentPreviewOrigins = env.NODE_ENV === "development"
  ? [process.env.V0_RUNTIME_URL, process.env.V0_DEV_APP_URL, process.env.V0_BUILD_URL, process.env.V0_SANDBOX_URL]
      .filter((origin): origin is string => Boolean(origin))
  : [];
const vercelDeploymentOrigins = env.NODE_ENV === "production"
  ? [process.env.VERCEL_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]
      .filter((origin): origin is string => Boolean(origin))
      .map((origin) => `https://${origin}`)
  : [];

export const allowedOrigins = [...new Set([
  env.FRONTEND_URL,
  ...env.CORS_ORIGINS.split(",").map((x) => x.trim()).filter(Boolean),
  ...developmentPreviewOrigins,
  ...vercelDeploymentOrigins,
  "https://blook-seven.vercel.app",
  "https://blook.cyfek.com",
  "http://localhost:3000",
])];
