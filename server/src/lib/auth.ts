import { randomInt } from "node:crypto";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "./prisma";
import { allowedOrigins, env } from "./env";
import { USERNAME_PATTERN, usernameBaseFromProfile, usernameCandidate } from "./username";

if (!env.BETTER_AUTH_SECRET) throw new Error("BETTER_AUTH_SECRET must be set (at least 32 characters)");

const productionEmailSender = "Blook <no-reply@blook.cyfek.com>";
const emailSender = env.NODE_ENV === "production" ? productionEmailSender : env.AUTH_EMAIL_FROM;

async function logResendFailure(context: string, response: Response) {
  const payload = await response.json().catch(() => null) as { name?: unknown; message?: unknown } | null;
  const message = typeof payload?.message === "string"
    ? payload.message.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted email]").slice(0, 500)
    : undefined;

  console.error(context, {
    status: response.status,
    ...(typeof payload?.name === "string" ? { name: payload.name } : {}),
    ...(message ? { message } : {}),
  });
}

// Social sign-up (Google) has no username field, so derive one from the profile.
async function allocateUsername(email: string | null | undefined, name: string | null | undefined) {
  const base = usernameBaseFromProfile(email, name);
  if (await isUsernameAvailable(base)) return base;
  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate = usernameCandidate(base, randomInt(1000, 10000).toString());
    if (USERNAME_PATTERN.test(candidate) && await isUsernameAvailable(candidate)) return candidate;
  }
  throw new APIError("INTERNAL_SERVER_ERROR", { message: "We couldn't create a username for this account. Please try again." });
}

async function isUsernameAvailable(username: string) {
  return (await prisma.user.findUnique({ where: { username }, select: { id: true } })) === null;
}

export const auth = betterAuth({
  appName: "Blook",
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  trustedOrigins: allowedOrigins,
  emailAndPassword: { enabled: true, requireEmailVerification: true, sendResetPassword: async ({ user, url }) => sendAuthEmail(user.email, "Reset your Blook password", url) },
  emailVerification: { sendOnSignUp: false, autoSignInAfterVerification: true, sendVerificationEmail: async ({ user, url }) => sendAuthEmail(user.email, "Verify your Blook email", url) },
  socialProviders: env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } } : {},
  user: { additionalFields: { username: { type: "string", required: false, input: true }, role: { type: "string", required: false, defaultValue: "CUSTOMER", input: false }, phoneNumber: { type: "string", required: false, input: true }, bio: { type: "string", required: false, input: true } } },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          if (typeof user.username === "string" && user.username.trim()) return;
          return { data: { username: await allocateUsername(user.email, user.name) } };
        },
      },
    },
  },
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
      from: emailSender,
      to,
      subject: "Verify your Blook account",
      text: `Your Blook verification code is ${code}. It expires in 15 minutes. If you did not request this, you can ignore this email.`,
      html: `<p>Use this code to verify your Blook account:</p><p style="font-size:28px;font-weight:700;letter-spacing:8px">${code}</p><p>This code expires in 15 minutes. If you did not request this, you can ignore this email.</p>`,
    }),
  });
  if (!response.ok) {
    await logResendFailure("Resend verification-code delivery failed", response);
    throw new APIError("SERVICE_UNAVAILABLE", { message: "We couldn't send the verification code. Please try again later." });
  }
}

export async function sendStaffInvitationEmail(input: { to: string; businessName: string; role: string; inviteUrl: string }) {
  if (!env.RESEND_API_KEY) {
    console.info(`Blook staff invitation (email not configured): ${input.inviteUrl}`);
    return { sent: false };
  }
  const safeUrl = input.inviteUrl.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const safeBusiness = input.businessName.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: emailSender,
        to: input.to,
        subject: `You're invited to join ${input.businessName} on Blook`,
        text: `${input.businessName} invited you to join their team on Blook as ${input.role.toLowerCase()}. Accept the invitation: ${input.inviteUrl} This link expires in 7 days.`,
        html: `<p>${safeBusiness} invited you to join their team on Blook as ${input.role.toLowerCase()}.</p><p><a href="${safeUrl}">Accept invitation</a></p><p>This link expires in 7 days. If you were not expecting this invitation, you can ignore this email.</p>`,
      }),
    });
    if (!response.ok) {
      await logResendFailure("Resend staff invitation failed", response);
      return { sent: false };
    }
    return { sent: true };
  } catch (error) {
    console.error("Staff invitation email failed", error instanceof Error ? error.message : "unknown error");
    return { sent: false };
  }
}

async function sendAuthEmail(to: string, subject: string, url: string) {
  if (!env.RESEND_API_KEY) {
    if (env.NODE_ENV === "production") throw new APIError("SERVICE_UNAVAILABLE", { message: "Email delivery is temporarily unavailable. Please try again later or continue with Google sign-in." });
    console.info(`${subject}: ${url}`);
    return;
  }
  const safeUrl = url.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const response = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: emailSender, to, subject, html: `<p>${subject}</p><p><a href="${safeUrl}">Continue to Blook</a></p>` }) });
  if (!response.ok) {
    await logResendFailure("Resend email delivery failed", response);
    throw new APIError("SERVICE_UNAVAILABLE", { message: "We couldn't send the verification email. Please try again later or contact support." });
  }
}
