"use client";

import { useEffect, useState } from "react";
import { apiRequest, ApiError } from "@/app/lib/api";
import { fetchOnboardingStatus, type Purpose } from "@/app/lib/onboarding-client";
import { OnboardingShell } from "@/app/components/OnboardingShell";
import { Icon, type IconName } from "@/app/components/Icons";

const OPTIONS: { purpose: Purpose; icon: IconName; title: string; description: string; tag: string }[] = [
  {
    purpose: "CUSTOMER",
    icon: "user",
    title: "I'm here to discover and book",
    tag: "Customer",
    description: "Find talented beauty professionals, explore their work, and book your next appointment.",
  },
  {
    purpose: "PROFESSIONAL",
    icon: "scissors",
    title: "I'm an independent beauty professional",
    tag: "Independent professional",
    description: "I offer beauty services independently and want to showcase my work, attract customers, and receive bookings.",
  },
  {
    purpose: "BUSINESS",
    icon: "store",
    title: "I own or manage a salon",
    tag: "Salon / beauty business",
    description: "I run a beauty business and want to manage services, staff, appointments, and my business profile.",
  },
];

export default function OnboardingPurposePage() {
  const [selected, setSelected] = useState<Purpose | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetchOnboardingStatus()
      .then((status) => {
        if (cancelled) return;
        if (status.onboarding.destination && status.onboarding.destination !== "/onboarding") {
          window.location.replace(status.onboarding.destination);
          return;
        }
        if (status.onboarding.purpose) setSelected(status.onboarding.purpose);
        setLoading(false);
      })
      .catch((reason) => {
        if (cancelled) return;
        if (reason instanceof ApiError && reason.status === 401) {
          window.location.replace("/auth?mode=sign-in&returnTo=%2Fonboarding");
          return;
        }
        setError(reason instanceof Error ? reason.message : "We couldn't load your onboarding. Please refresh and try again.");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const continueNext = async () => {
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      const result = await apiRequest<{ destination: string }>("/v1/onboarding/purpose", { method: "PUT", body: JSON.stringify({ purpose: selected }) });
      window.location.assign(result.data.destination);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 409) {
        window.location.replace("/onboarding");
        return;
      }
      setError(reason instanceof Error ? reason.message : "Could not save your choice. Please try again.");
      setBusy(false);
    }
  };

  return (
    <OnboardingShell
      eyebrow="Welcome to Blook"
      title="How would you like to use Blook?"
      subtitle="Choose the experience that best describes what you want to do on Blook. You can update your profile and settings later."
    >
      {loading ? (
        <div className="ob-card loading-stack">
          <div className="skeleton skeleton-block" />
          <div className="skeleton skeleton-block" />
        </div>
      ) : (
        <>
          <div className="choice-grid" role="radiogroup" aria-label="Choose how you want to use Blook">
            {OPTIONS.map((option) => {
              const active = selected === option.purpose;
              return (
                <button
                  key={option.purpose}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={`choice-card${active ? " selected" : ""}`}
                  onClick={() => setSelected(option.purpose)}
                >
                  <span className="choice-icon"><Icon name={option.icon} size={23} /></span>
                  <span className="badge badge-brand">{option.tag}</span>
                  <h3>{option.title}</h3>
                  <p>{option.description}</p>
                  <span className="choice-check">{active ? <><Icon name="check" size={14} /> Selected</> : "Tap to choose"}</span>
                </button>
              );
            })}
          </div>
          {error && <p className="alert alert-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}
          <div className="ob-actions">
            <span className="ob-footnote" style={{ margin: 0 }}>Not sure? Pick the closest option — you can add more to your account later.</span>
            <div className="ob-actions-right">
              <button type="button" className="btn btn-primary btn-lg" disabled={!selected || busy} onClick={() => void continueNext()}>
                {busy ? "Saving…" : "Continue"}
                <Icon name="arrow" size={17} />
              </button>
            </div>
          </div>
        </>
      )}
    </OnboardingShell>
  );
}
