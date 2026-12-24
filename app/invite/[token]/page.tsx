"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { apiRequest } from "@/app/lib/api";
import { formatDate } from "@/app/lib/onboarding-client";
import { Icon } from "@/components/Icons";

type InvitationPreview = {
  businessName: string;
  businessSlug: string;
  logo: string | null;
  role: "STAFF" | "MANAGER";
  title: string | null;
  invitedName: string;
  email: string;
  expiresAt: string;
  hasAccount: boolean;
};

type SessionUser = { id: string; name: string; email: string };

export default function InvitePage() {
  const params = useParams<{ token: string }>();
  const token = typeof params.token === "string" ? params.token : Array.isArray(params.token) ? params.token[0] : "";
  const [preview, setPreview] = useState<InvitationPreview | null>(null);
  const [sessionUser, setSessionUser] = useState<SessionUser | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [accepting, setAccepting] = useState(false);
  const [acceptError, setAcceptError] = useState("");

  useEffect(() => {
    let cancelled = false;
    if (!token) {
      setError("This invitation link is invalid.");
      setLoading(false);
      return;
    }
    Promise.all([
      apiRequest<InvitationPreview>(`/v1/invitations/${encodeURIComponent(token)}`).then((result) => result.data).catch((reason) => {
        throw new Error(reason instanceof Error ? reason.message : "This invitation is no longer valid.");
      }),
      fetch("/api/auth/get-session", { credentials: "same-origin" })
        .then((response) => response.json())
        .then((result) => (result?.user ? { id: result.user.id, name: result.user.name, email: result.user.email } as SessionUser : null))
        .catch(() => null),
    ])
      .then(([previewData, user]) => {
        if (cancelled) return;
        setPreview(previewData);
        setSessionUser(user);
      })
      .catch((reason) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "This invitation is no longer valid.");
      })
      .finally(() => {
        if (!cancelled) {
          setSessionChecked(true);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const returnTo = `/invite/${token}`;

  const accept = async () => {
    setAccepting(true);
    setAcceptError("");
    try {
      const result = await apiRequest<{ destination: string }>(`/v1/invitations/${encodeURIComponent(token)}/accept`, { method: "POST", body: "{}" });
      window.location.assign(result.data.destination || "/staff/dashboard");
    } catch (reason) {
      setAcceptError(reason instanceof Error ? reason.message : "Could not accept the invitation.");
      setAccepting(false);
    }
  };

  const switchAccount = async () => {
    await fetch("/api/auth/sign-out", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => undefined);
    window.location.assign(`/auth?mode=sign-in&returnTo=${encodeURIComponent(returnTo)}`);
  };

  if (loading) {
    return (
      <main className="auth-page">
        <a className="auth-brand" href="/"><img src="/blook.png" alt="Blook" /></a>
        <section className="auth-card loading-stack" style={{ width: "min(100%, 460px)" }}>
          <div className="skeleton skeleton-title" />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line" />
        </section>
      </main>
    );
  }

  if (error || !preview) {
    return (
      <main className="auth-page">
        <a className="auth-brand" href="/"><img src="/blook.png" alt="Blook" /></a>
        <section className="invite-card">
          <span className="empty-box-icon" style={{ margin: "0 auto 10px" }}><Icon name="mail" size={22} /></span>
          <h1>Invitation unavailable</h1>
          <p>{error || "This invitation link is invalid, expired or was already used."} Ask the business owner to send you a new invitation.</p>
          <div className="invite-actions">
            <a className="btn btn-primary" href="/">Go to Blook</a>
          </div>
        </section>
      </main>
    );
  }

  const emailMismatch = Boolean(sessionUser && sessionUser.email.toLowerCase() !== preview.email.toLowerCase());

  return (
    <main className="auth-page">
      <a className="auth-brand" href="/"><img src="/blook.png" alt="Blook" /></a>
      <section className="invite-card" aria-labelledby="invite-title">
        <div className="avatar">{preview.logo ? <img src={preview.logo} alt="" /> : preview.businessName.slice(0, 1).toUpperCase()}</div>
        <p className="ob-kicker">Team invitation</p>
        <h1 id="invite-title">Join {preview.businessName} on Blook</h1>
        <p>
          Hi {preview.invitedName}, <strong>{preview.businessName}</strong> invited you to join their team as {preview.role === "MANAGER" ? "a manager" : "a staff member"}{preview.title ? ` (${preview.title})` : ""}. This invitation was sent to <strong>{preview.email}</strong> and expires on {formatDate(preview.expiresAt)}.
        </p>

        {sessionChecked && !sessionUser && (
          <div className="invite-actions">
            <a className="btn btn-primary" href={`/auth?mode=sign-in&returnTo=${encodeURIComponent(returnTo)}`}>Sign in to accept</a>
            <a className="btn btn-outline" href={`/auth?mode=sign-up&returnTo=${encodeURIComponent(returnTo)}`}>Create a Blook account</a>
            <span className="field-hint">Use the email address this invitation was sent to. If you already have a Blook account, it will be linked automatically — no duplicate account is created.</span>
          </div>
        )}

        {sessionUser && emailMismatch && (
          <>
            <p className="alert alert-warn" role="alert" style={{ textAlign: "left", marginBottom: 12 }}>
              You&apos;re signed in as {sessionUser.email}. This invitation was sent to {preview.email}. Sign out and sign in with the invited address to accept.
            </p>
            <div className="invite-actions">
              <button type="button" className="btn btn-primary" onClick={() => void switchAccount()}>Sign out &amp; use invited account</button>
            </div>
          </>
        )}

        {sessionUser && !emailMismatch && (
          <>
            {acceptError && <p className="alert alert-error" role="alert" style={{ textAlign: "left", marginBottom: 12 }}>{acceptError}</p>}
            <div className="invite-actions">
              <button type="button" className="btn btn-primary btn-lg" disabled={accepting} onClick={() => void accept()}>{accepting ? "Accepting…" : "Accept invitation"}</button>
              <span className="field-hint">Signed in as {sessionUser.email}. Your personal Blook account stays yours.</span>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
