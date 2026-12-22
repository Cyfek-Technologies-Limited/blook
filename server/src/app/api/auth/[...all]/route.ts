import { auth } from "@/lib/auth";
import { requestSignupCode, resendSignupCode, verifySignupCode } from "@/lib/signup-verification";
import { toNextJsHandler } from "better-auth/next-js";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
const handlers = toNextJsHandler(auth);

async function withDiagnostic(
  handler: (request: Request) => Promise<Response>,
  request: Request
) {
  try {
    const response = await handler(request);
    if (response.status < 500) return response;

    const body = await response
      .clone()
      .text()
      .catch(() => "");
    try {
      const payload = JSON.parse(body) as {
        message?: unknown;
        error?: { message?: unknown };
      };
      const message = payload.message ?? payload.error?.message;
      if (
        typeof message === "string" &&
        message.trim() &&
        !/^(internal server error|server error)$/i.test(message.trim())
      )
        return response;
    } catch {
      // Replace an empty or non-JSON server error below with a safe diagnostic.
    }

    const path = new URL(request.url).pathname;
    const isSignUp = path.endsWith("/sign-up/email");
    const message = isSignUp
      ? "Account creation failed because the backend database may not be initialized. Deploy the Prisma migrations, then retry. If the database is initialized, check the backend logs and email verification settings."
      : "The authentication server failed to process this request. Check the backend Vercel runtime logs and database connection.";
    return NextResponse.json(
      { success: false, error: { code: "AUTH_SERVER_ERROR", message } },
      { status: response.status, headers: response.headers }
    );
  } catch (error) {
    console.error("Authentication route failed", error);
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "AUTH_SERVER_ERROR",
          message:
            "The authentication server failed before it could process this request. Check the backend Vercel runtime logs and database connection.",
        },
      },
      { status: 500 }
    );
  }
}

export const GET = (request: Request) => withDiagnostic(handlers.GET, request);
export const POST = (request: Request) => {
  const pathname = new URL(request.url).pathname;
  if (pathname.endsWith("/register/send-code")) return requestSignupCode(request);
  if (pathname.endsWith("/register/resend-code")) return resendSignupCode(request);
  if (pathname.endsWith("/register/verify-code")) return verifySignupCode(request);
  if (pathname.endsWith("/sign-up/email")) {
    return NextResponse.json(
      { message: "Verify your email before creating an account." },
      { status: 403 }
    );
  }
  return withDiagnostic(handlers.POST, request);
};
