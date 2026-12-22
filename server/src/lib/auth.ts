import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "./prisma";
import { allowedOrigins, env } from "./env";

if (!env.BETTER_AUTH_SECRET) throw new Error("BETTER_AUTH_SECRET must be set (at least 32 characters)");
export const auth = betterAuth({
  appName: "Blook",
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  trustedOrigins: allowedOrigins,
  emailAndPassword: { enabled: true, requireEmailVerification: true, sendResetPassword: async ({ user, url }) => sendAuthEmail(user.email, "Reset your Blook password", url) },
  emailVerification: { sendOnSignUp: false, autoSignInAfterVerification: true, sendVerificationEmail: async ({ user, url }) => sendAuthEmail(user.email, "Verify your Blook email", url) },
  socialProviders: env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } } : {},
  user: { additionalFields: { username: { type: "string", required: true, input: true }, role: { type: "string", required: false, defaultValue: "CUSTOMER", input: false }, phoneNumber: { type: "string", required: false, input: true }, bio: { type: "string", required: false, input: true } } },
  advanced: {
    useSecureCookies: env.NODE_ENV === "production",
    ...(env.NODE_ENV === "development" ? {
      defaultCookieAttributes: { sameSite: "none" as const, secure: true },
    } : {}),
  },
});

export async function sendSignupVerificationCode(to: string, code: string) {
  if (!env.RESEND_API_KEY) {
    if (env.NODE_ENV === "production") throw new APIError("SERVICE_UNAVAILABLE", { message: "Email delivery is temporarily unavailable. Please try again later." });
    console.info(`Blook email verification code (development only): ${code}`);
    return;
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env.AUTH_EMAIL_FROM,
      to,
      subject: "Verify your Blook account",
      text: `Your Blook verification code is ${code}. It expires in 15 minutes. If you did not request this, you can ignore this email.`,
      html: `<p>Use this code to verify your Blook account:</p><p style="font-size:28px;font-weight:700;letter-spacing:8px">${code}</p><p>This code expires in 15 minutes. If you did not request this, you can ignore this email.</p>`,
    }),
  });
  if (!response.ok) {
    console.error(`Resend verification-code delivery failed with status ${response.status}`);
    throw new APIError("SERVICE_UNAVAILABLE", { message: "We couldn't send the verification code. Please try again later." });
  }
}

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
