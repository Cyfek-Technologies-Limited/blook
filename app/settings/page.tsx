"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchOnboardingStatus, signOut } from "@/app/lib/onboarding-client";
import { AccountGate } from "@/app/components/AccountGate";
import { CustomerShell } from "@/app/components/CustomerShell";
import { Icon } from "@/app/components/Icons";

export default function SettingsPage() {
  return (
    <AccountGate require="customer">
      <CustomerShell>
        <SettingsContent />
      </CustomerShell>
    </AccountGate>
  );
}

function SettingsContent() {
  const [user, setUser] = useState<{ name: string; username: string; email: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetchOnboardingStatus()
      .then((status) => {
        if (!cancelled) setUser(status.user);
      })
      .catch((reason) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load your account.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return <div className="loading-stack"><div className="skeleton skeleton-title" /><div className="skeleton skeleton-block" /></div>;
  }

  return (
    <>
      {error && <p className="alert alert-error" role="alert">{error}</p>}
      <div className="dash-grid">
        <section className="panel">
          <div className="panel-head">
            <h2>Account</h2>
            <span>Personal login details</span>
          </div>
          {user && (
            <dl className="summary-list">
              <div className="summary-row"><dt>Name</dt><dd>{user.name}</dd></div>
              <div className="summary-row"><dt>Username</dt><dd>@{user.username}</dd></div>
              <div className="summary-row"><dt>Email</dt><dd>{user.email}</dd></div>
              <div className="summary-row"><dt>Account type</dt><dd>Customer</dd></div>
            </dl>
          )}
          <p className="field-hint" style={{ marginTop: 12 }}>To change your name, photo, location or beauty interests, edit your profile.</p>
          <div className="dash-actions" style={{ marginTop: 14 }}>
            <Link href="/profile" className="btn btn-primary btn-sm">Edit profile</Link>
            <Link href="/appointments" className="btn btn-outline btn-sm">Appointments</Link>
          </div>
        </section>
        <div className="dash-stack">
          <section className="panel">
            <div className="panel-head"><h2>Notifications</h2><span>Email preferences</span></div>
            <p className="panel-sub" style={{ margin: 0 }}>Booking confirmations and important account emails are always sent to {user?.email ?? "your email"}. Fine-grained notification controls are coming in a later update.</p>
          </section>
          <section className="panel">
            <div className="panel-head"><h2>Session</h2><span>This device</span></div>
            <p className="panel-sub">Sign out of Blook on this device. You can sign back in anytime.</p>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => void signOut()}>
              <Icon name="logout" size={15} />
              Sign out
            </button>
          </section>
        </div>
      </div>
    </>
  );
}
