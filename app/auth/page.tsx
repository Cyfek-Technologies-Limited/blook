"use client";

import { FormEvent, useEffect, useState } from "react";

type AuthMode = "sign-in" | "sign-up";

function safeReturnTo(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/";
  return value;
}

async function authErrorMessage(response: Response, fallback: string) {
  const raw = await response.text().catch(() => "");
  let parsed: unknown;
  try {
    parsed = raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    parsed = raw;
  }
  if (
    typeof parsed === "string" &&
    parsed.trim() &&
    !/^\d+$/.test(parsed.trim())
  ) {
    if (
      response.status >= 500 &&
      /^(internal server error|server error)$/i.test(parsed.trim())
    )
      return fallback;
    return parsed.trim();
  }
  if (parsed && typeof parsed === "object") {
    const value = parsed as {
      code?: unknown;
      message?: unknown;
      error?: { code?: unknown; message?: unknown };
      errors?: { message?: unknown }[];
    };
    const code = value.code ?? value.error?.code;
    if (code === "USERNAME_TAKEN")
      return "Username already in use. Please choose another.";
    if (code === "EMAIL_TAKEN")
      return "This email is already registered. Sign in or use another email.";
    const message = value.message ?? value.error?.message ?? value.errors?.[0]?.message;
    if (typeof message === "string" && message.trim()) {
      if (
        response.status >= 500 &&
        /^(internal server error|server error)$/i.test(message.trim())
      )
        return fallback;
      return message;
    }
  }
  return response.status >= 500
    ? fallback
    : `${fallback} (${response.status}${
        response.statusText ? `: ${response.statusText}` : ""
      }).`;
}

export default function AuthPage() {
  const [mode, setMode] = useState<AuthMode>("sign-in");
  const [returnTo, setReturnTo] = useState("/");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setMode(params.get("mode") === "sign-up" ? "sign-up" : "sign-in");
    setReturnTo(safeReturnTo(params.get("returnTo")));
    let cancelled = false;
    fetch("/api/auth/get-session", { credentials: "same-origin" })
      .then((response) => response.json())
      .then(async (result) => {
        if (cancelled || !(result?.user || result?.session)) return;
        const requested = safeReturnTo(params.get("returnTo"));
        if (requested !== "/") {
          window.location.replace(requested);
          return;
        }
        try {
          const statusResponse = await fetch("/api/backend/v1/onboarding/status", { credentials: "same-origin" });
          const statusResult = await statusResponse.json().catch(() => null) as { success?: boolean; data?: { onboarding?: { destination?: string } } } | null;
          const destination = statusResult?.success ? statusResult.data?.onboarding?.destination : undefined;
          if (!cancelled) window.location.replace(destination || "/onboarding");
        } catch {
          if (!cancelled) window.location.replace("/onboarding");
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (mode === "sign-up") {
        const response = await fetch("/api/auth/register/send-code", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, username, email, password }),
        });
        if (!response.ok)
          throw new Error(
            await authErrorMessage(
              response,
              "We couldn’t send a verification code right now. Please try again later."
            )
          );
        const result = (await response.json()) as { registrationId: string };
        const verifyUrl = new URL("/auth/verify", window.location.origin);
        verifyUrl.searchParams.set("registrationId", result.registrationId);
        verifyUrl.searchParams.set("email", email);
        verifyUrl.searchParams.set("returnTo", returnTo);
        window.location.assign(verifyUrl.toString());
      } else {
        const response = await fetch("/api/auth/sign-in/email", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email,
            password,
            callbackURL: `${window.location.origin}${returnTo}`,
          }),
        });
        if (!response.ok)
          throw new Error(
            await authErrorMessage(
              response,
              "We couldn’t sign you in. Check your email and password, then try again."
            )
          );
        if (returnTo !== "/") {
          window.location.assign(returnTo);
          return;
        }
        let destination = "/onboarding";
        try {
          const statusResponse = await fetch("/api/backend/v1/onboarding/status", { credentials: "same-origin" });
          const statusResult = await statusResponse.json().catch(() => null) as { success?: boolean; data?: { onboarding?: { destination?: string } } } | null;
          if (statusResult?.success && statusResult.data?.onboarding?.destination) destination = statusResult.data.onboarding.destination;
        } catch {
          destination = "/onboarding";
        }
        window.location.assign(destination);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Authentication failed.");
    } finally {
      setBusy(false);
    }
  };

  const continueWithGoogle = async () => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/auth/sign-in/social", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: "google",
          callbackURL: `${window.location.origin}/auth/continue?returnTo=${encodeURIComponent(returnTo)}`,
        }),
      });
      const result = (await response.json().catch(() => null)) as {
        url?: string;
        message?: string;
        error?: { message?: string };
      } | null;
      if (!response.ok || !result?.url)
        throw new Error(
          result?.message ??
            result?.error?.message ??
            "Google sign-in is not configured yet."
        );
      window.location.assign(result.url);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Google sign-in failed."
      );
      setBusy(false);
    }
  };

  return (
    <main className="auth-page">
      <a className="auth-brand" href="/">
        <img src="/blook.png" alt="Blook" />
      </a>
      <section className="auth-card">
        <p className="eyebrow">Welcome to Blook</p>
        <h1>
          {mode === "sign-in" ? "Sign in to continue" : "Create your account"}
        </h1>
        <p className="auth-intro">
          {mode === "sign-in"
            ? "Save your favourite looks and book with beauty professionals."
            : "We’ll email you a 6-digit code. Your account is created only after you verify your email."}
        </p>
        <button
          className="google-sign-in"
          type="button"
          onClick={continueWithGoogle}
          disabled={busy}
        >
          <span className="google-mark">G</span>
          {busy ? "Connecting…" : "Continue with Google"}
        </button>
        <div className="auth-divider">
          <span>or use email</span>
        </div>
        <form className="auth-form" onSubmit={submit}>
          {mode === "sign-up" && (
            <>
              <label>
                Your name
                <input
                  required
                  autoComplete="name"
                  maxLength={120}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
              <label>
                Username
                <input
                  required
                  autoComplete="off"
                  spellCheck={false}
                  minLength={3}
                  maxLength={30}
                  pattern="[A-Za-z0-9_.]{3,30}"
                  title="Use 3–30 letters, numbers, dots, or underscores. Do not enter your email address."
                  value={username}
                  onChange={(event) =>
                    setUsername(
                      event.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9_.]/g, "")
                        .slice(0, 30)
                    )
                  }
                />
                <span className="auth-field-hint">
                  3–30 letters, numbers, dots, or underscores. No email address.
                </span>
              </label>
            </>
          )}
          <label>
            Email
            <input
              required
              type="email"
              autoComplete="email"
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label>
            Password
            <input
              required
              type="password"
              autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
              minLength={8}
              maxLength={128}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}
          {message && (
            <p className="auth-message" role="status">
              {message}
            </p>
          )}
          <button className="book-button auth-submit" disabled={busy}>
            {busy
              ? "Please wait…"
              : mode === "sign-in"
              ? "Sign in"
              : "Create account"}
          </button>
        </form>
        <button
          className="auth-mode-toggle"
          type="button"
          onClick={() => {
            setMode(mode === "sign-in" ? "sign-up" : "sign-in");
            setError("");
            setMessage("");
          }}
        >
          {mode === "sign-in"
            ? "New to Blook? Create an account"
            : "Already have an account? Sign in"}
        </button>
      </section>
    </main>
  );
}
