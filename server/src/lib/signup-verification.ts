import { createCipheriv, createDecipheriv, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth, sendSignupVerificationCode } from "@/lib/auth";
import { allowedOrigins, env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rate-limit";

const challengePrefix = "pending-signup:";
const codeLifetimeMs = 15 * 60 * 1000;
const registrationSchema = z.object({
  name: z.string().trim().min(1).max(120),
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9_.]{3,30}$/),
  email: z.string().trim().email().max(254).transform(value => value.toLowerCase()),
  password: z.string().min(8).max(128),
}).strict();
const challengeIdSchema = z.string().regex(/^[A-Za-z0-9_-]{32}$/);
const challengeValueSchema = z.object({
  version: z.literal(1),
  iv: z.string(),
  tag: z.string(),
  encrypted: z.string(),
  codeHash: z.string().regex(/^[a-f0-9]{64}$/),
});

type SignupData = z.infer<typeof registrationSchema>;
type ChallengeValue = z.infer<typeof challengeValueSchema>;

function json(message: string, status: number, extra: Record<string, string> = {}) {
  return NextResponse.json({ message, ...extra }, { status });
}

function isUniqueConstraintError(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

function uniqueConstraintField(error: unknown): "email" | "username" | null {
  if (typeof error !== "object" || error === null || !("meta" in error)) return null;
  const target = (error.meta as { target?: unknown } | undefined)?.target;
  const fields = Array.isArray(target) ? target : [target];
  if (fields.some(field => typeof field === "string" && field.toLowerCase().includes("username"))) return "username";
  if (fields.some(field => typeof field === "string" && field.toLowerCase().includes("email"))) return "email";
  return null;
}

function duplicateResponse(field: "email" | "username") {
  return field === "username"
    ? json("Username already in use. Please choose another.", 409, { code: "USERNAME_TAKEN" })
    : json("This email is already registered. Sign in or use another email.", 409, { code: "EMAIL_TAKEN" });
}

function isTrustedRequest(request: Request) {
  const origin = request.headers.get("origin");
  return Boolean(origin && allowedOrigins.includes(origin));
}

function requestIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

function secretKey(purpose: string) {
  return createHmac("sha256", env.BETTER_AUTH_SECRET!).update(`blook:${purpose}`).digest();
}

function codeHash(registrationId: string, code: string) {
  return createHmac("sha256", secretKey("signup-code"))
    .update(`${registrationId}:${code}`)
    .digest("hex");
}

function emailRateLimitKey(email: string) {
  return createHmac("sha256", secretKey("signup-email-limit")).update(email).digest("hex");
}

function encryptSignupData(registrationId: string, data: SignupData, code: string): ChallengeValue {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", secretKey("pending-signup"), iv);
  cipher.setAAD(Buffer.from(registrationId));
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(data), "utf8"), cipher.final()]);
  return {
    version: 1,
    iv: iv.toString("base64url"),
    tag: cipher.getAuthTag().toString("base64url"),
    encrypted: encrypted.toString("base64url"),
    codeHash: codeHash(registrationId, code),
  };
}

function decryptSignupData(registrationId: string, value: ChallengeValue): SignupData {
  const decipher = createDecipheriv("aes-256-gcm", secretKey("pending-signup"), Buffer.from(value.iv, "base64url"));
  decipher.setAAD(Buffer.from(registrationId));
  decipher.setAuthTag(Buffer.from(value.tag, "base64url"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(value.encrypted, "base64url")),
    decipher.final(),
  ]).toString("utf8");
  return registrationSchema.parse(JSON.parse(decrypted));
}

function randomCode() {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

function matchesCode(registrationId: string, code: string, storedHash: string) {
  const supplied = Buffer.from(codeHash(registrationId, code), "hex");
  const expected = Buffer.from(storedHash, "hex");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

function parseChallenge(value: string): ChallengeValue | null {
  const parsed = challengeValueSchema.safeParse(JSON.parse(value));
  return parsed.success ? parsed.data : null;
}

function registrationIdentifier(registrationId: string) {
  return `${challengePrefix}${registrationId}`;
}

function newRegistrationId() {
  return randomBytes(24).toString("base64url");
}

async function rateLimited(key: string, limit: number, windowMs: number) {
  const result = await enforceRateLimit(key, limit, windowMs);
  return !result.allowed;
}

async function removeExpiredChallenges() {
  await prisma.verification.deleteMany({
    where: { identifier: { startsWith: challengePrefix }, expiresAt: { lt: new Date() } },
  });
}

export async function requestSignupCode(request: Request) {
  if (!isTrustedRequest(request)) return json("Request origin is not allowed.", 403);
  try {
    const ip = requestIp(request);
    if (await rateLimited(`signup-code-request:${ip}`, 5, codeLifetimeMs)) {
      return json("Too many verification requests. Please try again later.", 429);
    }
    const input = registrationSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) return json("Enter a valid name, username, email, and password.", 400);

    const { email, username } = input.data;
    const [existingEmail, existingUsername] = await Promise.all([
      prisma.user.findUnique({ where: { email }, select: { id: true } }),
      prisma.user.findUnique({ where: { username }, select: { id: true } }),
    ]);
    if (existingUsername) return duplicateResponse("username");
    if (existingEmail) return duplicateResponse("email");

    await removeExpiredChallenges();
    const registrationId = newRegistrationId();
    const emailRateLimited = await rateLimited(`signup-code-email:${emailRateLimitKey(email)}`, 3, codeLifetimeMs);
    if (emailRateLimited) {
      return json("Too many verification requests for this address. Please wait before requesting another code.", 429, {
        code: "EMAIL_CODE_RATE_LIMITED",
      });
    }

    const code = randomCode();
    const identifier = registrationIdentifier(registrationId);
    await prisma.verification.create({
      data: {
        identifier,
        value: JSON.stringify(encryptSignupData(registrationId, input.data, code)),
        expiresAt: new Date(Date.now() + codeLifetimeMs),
      },
    });

    try {
      await sendSignupVerificationCode(email, code);
    } catch {
      await prisma.verification.deleteMany({ where: { identifier } });
      return json("We couldn't send a verification code right now. Please try again later.", 503);
    }

    return NextResponse.json({
      registrationId,
      message: "A verification code was sent. Check your inbox and spam folder.",
    }, { status: 202 });
  } catch (error) {
    console.error("Signup verification request failed", error instanceof Error ? error.message : "unknown error");
    return json("We couldn't start account verification. Please try again later.", 500);
  }
}

export async function resendSignupCode(request: Request) {
  if (!isTrustedRequest(request)) return json("Request origin is not allowed.", 403);
  try {
    const ip = requestIp(request);
    if (await rateLimited(`signup-code-resend:${ip}`, 10, codeLifetimeMs)) {
      return json("Too many verification requests. Please try again later.", 429);
    }
    const body = await request.json().catch(() => null) as { registrationId?: unknown } | null;
    const parsedId = challengeIdSchema.safeParse(body?.registrationId);
    if (!parsedId.success) return json("This verification request has expired. Start again to get a new code.", 400);
    if (await rateLimited(`signup-code-resend-registration:${parsedId.data}`, 3, codeLifetimeMs)) {
      return json("Too many verification requests. Please try again later.", 429);
    }

    const identifier = registrationIdentifier(parsedId.data);
    const challenge = await prisma.verification.findFirst({
      where: { identifier, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
      select: { id: true, value: true },
    });
    if (!challenge) {
      return json("This verification request is no longer active. Return to sign up to request a new code.", 410, {
        code: "VERIFICATION_REQUEST_EXPIRED",
      });
    }

    const previous = parseChallenge(challenge.value);
    if (!previous) {
      await prisma.verification.deleteMany({ where: { id: challenge.id } });
      return json("This verification request has expired. Start again to get a new code.", 400);
    }
    const signupData = decryptSignupData(parsedId.data, previous);
    const code = randomCode();
    await prisma.verification.update({
      where: { id: challenge.id },
      data: { value: JSON.stringify(encryptSignupData(parsedId.data, signupData, code)), expiresAt: new Date(Date.now() + codeLifetimeMs) },
    });
    try {
      await sendSignupVerificationCode(signupData.email, code);
    } catch {
      await prisma.verification.deleteMany({ where: { id: challenge.id } });
      return json("We couldn't send a new verification code. Please start again later.", 503);
    }

    return NextResponse.json({ message: "A new verification code was sent. Check your inbox and spam folder." }, { status: 202 });
  } catch (error) {
    console.error("Signup verification resend failed", error instanceof Error ? error.message : "unknown error");
    return json("We couldn't resend the code. Please try again later.", 500);
  }
}

export async function verifySignupCode(request: Request) {
  if (!isTrustedRequest(request)) return json("Request origin is not allowed.", 403);
  try {
    const body = await request.json().catch(() => null) as { registrationId?: unknown; code?: unknown } | null;
    const parsedId = challengeIdSchema.safeParse(body?.registrationId);
    const parsedCode = z.string().regex(/^\d{6}$/).safeParse(body?.code);
    if (!parsedId.success || !parsedCode.success) return json("Enter the 6-digit code sent to your email.", 400);

    const ip = requestIp(request);
    const challengeId = parsedId.data;
    if (await rateLimited(`signup-code-verify-ip:${ip}`, 20, codeLifetimeMs) ||
        await rateLimited(`signup-code-verify:${challengeId}`, 5, codeLifetimeMs)) {
      return json("Too many attempts. Request a new verification code.", 429);
    }

    const identifier = registrationIdentifier(challengeId);
    const challenge = await prisma.verification.findFirst({
      where: { identifier, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
      select: { id: true, value: true, createdAt: true },
    });
    if (!challenge) return json("This code is invalid or expired. Request a new code and try again.", 400);
    const stored = parseChallenge(challenge.value);
    if (!stored || !matchesCode(challengeId, parsedCode.data, stored.codeHash)) {
      return json("This code is invalid or expired. Request a new code and try again.", 400);
    }

    const signupData = decryptSignupData(challengeId, stored);
    const existing = await prisma.user.findUnique({
      where: { email: signupData.email },
      select: { id: true, username: true, emailVerified: true, createdAt: true },
    });
    let verifiedUserId: string;

    if (existing) {
      if (existing.emailVerified || existing.username !== signupData.username || existing.createdAt < challenge.createdAt) {
        await prisma.verification.deleteMany({ where: { id: challenge.id } });
        return duplicateResponse("email");
      }
      await prisma.user.update({ where: { id: existing.id }, data: { emailVerified: true } });
      verifiedUserId = existing.id;
    } else {
      const existingUsername = await prisma.user.findUnique({
        where: { username: signupData.username },
        select: { id: true },
      });
      if (existingUsername) {
        await prisma.verification.deleteMany({ where: { id: challenge.id } });
        return duplicateResponse("username");
      }

      let signupResponse: Response;
      try {
        signupResponse = await auth.api.signUpEmail({
          body: {
            email: signupData.email,
            password: signupData.password,
            name: signupData.name,
            username: signupData.username,
          },
          headers: request.headers,
          asResponse: true,
        });
      } catch (error) {
        if (!isUniqueConstraintError(error)) throw error;
        const target = uniqueConstraintField(error);
        await prisma.verification.deleteMany({ where: { id: challenge.id } });
        if (target) return duplicateResponse(target);
        const [emailConflict, usernameConflict] = await Promise.all([
          prisma.user.findUnique({ where: { email: signupData.email }, select: { id: true } }),
          prisma.user.findUnique({ where: { username: signupData.username }, select: { id: true } }),
        ]);
        if (usernameConflict) return duplicateResponse("username");
        if (emailConflict) return duplicateResponse("email");
        return json("We couldn't create your account with those details. Please review them and try again.", 409, { code: "ACCOUNT_CONFLICT" });
      }
      if (!signupResponse.ok) {
        await prisma.verification.deleteMany({ where: { id: challenge.id } });
        const [emailConflict, usernameConflict] = await Promise.all([
          prisma.user.findUnique({ where: { email: signupData.email }, select: { id: true } }),
          prisma.user.findUnique({ where: { username: signupData.username }, select: { id: true } }),
        ]);
        if (usernameConflict) return duplicateResponse("username");
        if (emailConflict) return duplicateResponse("email");
        return json("We couldn't create your account right now. Please try again later.", 503, { code: "ACCOUNT_CREATION_FAILED" });
      }
      const createdUser = await prisma.user.findUnique({
        where: { email: signupData.email },
        select: { id: true, username: true },
      });
      if (!createdUser || createdUser.username !== signupData.username) {
        return json("We couldn't finish creating your account. Please try again.", 500);
      }
      await prisma.user.update({ where: { id: createdUser.id }, data: { emailVerified: true } });
      verifiedUserId = createdUser.id;
    }

    await prisma.verification.deleteMany({ where: { id: challenge.id } });

    let sessionResponse: Response | null = null;
    try {
      const signIn = await auth.api.signInEmail({
        body: { email: signupData.email, password: signupData.password },
        headers: request.headers,
        asResponse: true,
      });
      if (signIn.ok) sessionResponse = signIn;
    } catch (error) {
      console.error("Post-verification sign-in failed", error instanceof Error ? error.message : "unknown error");
    }

    const { resolveOnboardingState } = await import("@/lib/onboarding");
    const onboarding = await resolveOnboardingState(verifiedUserId);
    const response = NextResponse.json(
      {
        message: "Your email is verified. Taking you to onboarding…",
        redirectTo: onboarding.destination,
        signedIn: Boolean(sessionResponse),
      },
      { status: 201 }
    );
    if (sessionResponse) {
      for (const cookie of sessionResponse.headers.getSetCookie()) {
        response.headers.append("set-cookie", cookie);
      }
    }
    return response;
  } catch (error) {
    console.error("Signup verification failed", error instanceof Error ? error.message : "unknown error");
    return json("We couldn't verify your code. Please try again later.", 500);
  }
}
