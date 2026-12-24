'use client';

import { useEffect, useState } from 'react';
import { fetchOnboardingStatus } from '@/app/lib/onboarding-client';

function safeReturnTo(value: string | null) {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return '/';
  return value;
}

export default function AuthContinuePage() {
  const [message, setMessage] = useState('Finishing sign in…');

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    const returnTo = safeReturnTo(params.get('returnTo'));
    fetch('/api/auth/get-session', { credentials: 'same-origin' })
      .then((response) => response.json())
      .then(async (session) => {
        if (cancelled) return;
        if (!session?.user && !session?.session) {
          window.location.replace(`/auth?mode=sign-in&returnTo=${encodeURIComponent(returnTo)}`);
          return;
        }
        try {
          const status = await fetchOnboardingStatus();
          if (cancelled) return;
          const destination = returnTo !== '/' ? returnTo : status.onboarding.destination || '/onboarding';
          window.location.replace(destination);
        } catch {
          if (!cancelled) window.location.replace(returnTo);
        }
      })
      .catch(() => {
        if (!cancelled) setMessage('We could not check your sign-in status. Please try signing in again.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="auth-page">
      <a className="auth-brand" href="/"><img src="/blook.png" alt="Blook" /></a>
      <section className="auth-card">
        <p className="eyebrow">Welcome back</p>
        <h1>One moment…</h1>
        <p className="auth-intro">{message}</p>
        <a className="book-button auth-submit" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }} href="/auth?mode=sign-in">Go to sign in</a>
      </section>
    </main>
  );
}
