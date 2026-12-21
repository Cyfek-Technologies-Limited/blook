import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "./prisma";
import { allowedOrigins, env } from "./env";

if (!env.BETTER_AUTH_SECRET) throw new Error("BETTER_AUTH_SECRET must be set (at least 32 characters)");
const emailVerificationEnabled = Boolean(env.RESEND_API_KEY);
export const auth = betterAuth({
  appName: "Blook",
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  trustedOrigins: allowedOrigins,
  emailAndPassword: { enabled: true, requireEmailVerification: emailVerificationEnabled, sendResetPassword: async ({ user, url }) => sendAuthEmail(user.email, "Reset your Blook password", url) },
  emailVerification: { sendOnSignUp: emailVerificationEnabled, autoSignInAfterVerification: true, sendVerificationEmail: async ({ user, url }) => sendAuthEmail(user.email, "Verify your Blook email", url) },
  socialProviders: env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } } : {},
  user: { additionalFields: { username: { type: "string", required: true, input: true }, role: { type: "string", required: false, defaultValue: "CUSTOMER", input: false }, phoneNumber: { type: "string", required: false, input: true }, bio: { type: "string", required: false, input: true } } },
  advanced: { useSecureCookies: env.NODE_ENV === "production", crossSubDomainCookies: { enabled: env.NODE_ENV === "production", domain: new URL(env.BETTER_AUTH_URL).hostname.split(".").slice(-2).join(".") } },
});

async function sendAuthEmail(to: string, subject: string, url: string) {
  if (!env.RESEND_API_KEY) {
    if (env.NODE_ENV === "production") throw new APIError("SERVICE_UNAVAILABLE", { message: "Email delivery is temporarily unavailable. Please try again later or continue with Google sign-in." });
    console.info(`${subject}: ${url}`);
    return;
  }
  const safeUrl = url.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const response = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: env.AUTH_EMAIL_FROM, to, subject, html: `<p>${subject}</p><p><a href="${safeUrl}">Continue to Blook</a></p>` }) });
  if (!response.ok) {
    console.error(`Resend email delivery failed with status ${response.status}`);
    throw new APIError("SERVICE_UNAVAILABLE", { message: "We couldn't send the verification email. Please try again later or contact support." });
  }
}
