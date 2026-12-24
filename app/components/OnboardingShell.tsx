"use client";

import type { ReactNode } from "react";

export function OnboardingShell({
  eyebrow,
  title,
  subtitle,
  steps,
  current,
  onStepClick,
  children,
  narrow,
}: {
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  steps?: string[];
  current?: number;
  onStepClick?: (step: number) => void;
  children: ReactNode;
  narrow?: boolean;
}) {
  return (
    <div className="ob-page">
      <header className="ob-top">
        <a href="/" aria-label="Blook home">
          <img src="/blook.png" alt="Blook" />
        </a>
        <span className="ob-top-note">Your progress is saved as you go</span>
      </header>
      <div className={`ob-shell${narrow ? " narrow" : ""}`}>
        {eyebrow && <p className="ob-kicker">{eyebrow}</p>}
        {title && <h1 className="ob-heading">{title}</h1>}
        {subtitle && <p className="ob-sub">{subtitle}</p>}
        {steps && steps.length > 0 && typeof current === "number" && (
          <nav className="ob-progress" aria-label="Onboarding steps">
            {steps.map((label, index) => {
              const stepNumber = index + 1;
              const state = current === stepNumber ? "active" : current > stepNumber ? "done" : "";
              return (
                <button
                  key={label}
                  type="button"
                  className={`ob-step ${state}`}
                  disabled={!onStepClick || stepNumber >= current}
                  onClick={() => onStepClick?.(stepNumber)}
                  aria-current={current === stepNumber ? "step" : undefined}
                >
                  <span className="ob-step-bar" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        )}
        {children}
      </div>
    </div>
  );
}
