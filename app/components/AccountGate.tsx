"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ApiError } from "@/app/lib/api";
import { fetchOnboardingStatus } from "@/app/lib/onboarding-client";

type Requirement = "customer" | "provider" | "business" | "staff";

export function AccountGate({ require: requirement, children }: { require: Requirement; children: ReactNode }) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const currentPath = `${window.location.pathname}${window.location.search}`;
    fetchOnboardingStatus()
      .then((status) => {
        if (cancelled) return;
        const onboarding = status.onboarding;
        let allowed = false;
        if (requirement === "customer") allowed = onboarding.purpose === "CUSTOMER" && onboarding.destination === "/discover";
        if (requirement === "provider") allowed = onboarding.purpose === "PROFESSIONAL" && onboarding.ownedProvider?.profileType === "PROFESSIONAL" && onboarding.status === "COMPLETED";
        if (requirement === "business") allowed = onboarding.ownedProvider?.profileType === "BUSINESS" && onboarding.status === "COMPLETED";
        if (requirement === "staff") allowed = Boolean(onboarding.staffAt);

        if (allowed) {
          setState("ready");
          return;
        }
        const destination = onboarding.destination || "/onboarding";
        if (destination !== window.location.pathname) {
          window.location.replace(destination);
          return;
        }
        setError("This area isn't available for your account yet.");
        setState("error");
      })
      .catch((reason) => {
        if (cancelled) return;
        if (reason instanceof ApiError && reason.status === 401) {
          window.location.replace(`/auth?mode=sign-in&returnTo=${encodeURIComponent(currentPath)}`);
          return;
        }
        setError(reason instanceof Error ? reason.message : "Could not verify your account access.");
        setState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [requirement]);

  if (state === "ready") return <>{children}</>;
  if (state === "error") {
    return (
      <div className="ob-page">
        <div className="ob-shell narrow">
          <div className="ob-card">
            <p className="ob-kicker">Account access</p>
            <h1 className="ob-heading" style={{ fontSize: 24 }}>We couldn&apos;t open this page</h1>
            <p className="ob-sub">{error}</p>
            <div className="ob-actions">
              <a className="btn btn-primary" href="/onboarding">Continue onboarding</a>
              <a className="btn btn-outline" href="/">Back to Blook</a>
            </div>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="ob-page">
      <div className="ob-shell narrow">
        <div className="loading-stack">
          <div className="skeleton skeleton-title" />
          <div className="skeleton skeleton-block" />
          <div className="skeleton skeleton-block" />
        </div>
      </div>
    </div>
  );
}
