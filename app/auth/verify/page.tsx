'use client';

import { FormEvent, useEffect, useState } from 'react';

function safeReturnTo(value: string | null) {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return '/';
  return value;
}

export default function VerifyEmailPage() {
  const [registrationId, setRegistrationId] = useState('');
  const [email, setEmail] = useState('');
  const [returnTo, setReturnTo] = useState('/');
  const [paramsReady, setParamsReady] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [verified, setVerified] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [redirectTo, setRedirectTo] = useState('/onboarding');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setRegistrationId(params.get('registrationId') ?? '');
    setEmail(params.get('email') ?? '');
    setReturnTo(safeReturnTo(params.get('returnTo')));
    setParamsReady(true);
  }, []);

  const target = returnTo.startsWith('/invite/') ? returnTo : redirectTo;

  const verify = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/auth/register/verify-code', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ registrationId, code }),
      });
      const result = await response.json().catch(() => null) as { message?: string; redirectTo?: string; signedIn?: boolean } | null;
      if (!response.ok) throw new Error(result?.message ?? 'That code could not be verified. Request a new code and try again.');
      const destination = result?.redirectTo || '/onboarding';
      setVerified(true);
      setSignedIn(Boolean(result?.signedIn));
      setRedirectTo(destination);
      setMessage(result?.message ?? 'Your email is verified.');
      if (result?.signedIn) {
        const nextUrl = returnTo.startsWith('/invite/') ? returnTo : destination;
        window.setTimeout(() => window.location.assign(nextUrl), 650);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'That code could not be verified. Request a new code and try again.');
    } finally {
      setBusy(false);
    }
  };

  const resendCode = async () => {
    setResending(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/auth/register/resend-code', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ registrationId }),
      });
      const result = await response.json().catch(() => null) as { message?: string } | null;
      if (!response.ok) throw new Error(result?.message ?? 'A new code could not be sent. Please try again later.');
      setCode('');
      setMessage(result?.message ?? 'If your address can be registered, a new code has been sent.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'A new code could not be sent. Please try again later.');
    } finally {
      setResending(false);
    }
  };

  const signInUrl = `/auth?mode=sign-in&returnTo=${encodeURIComponent(returnTo)}`;

  return <main className="auth-page">
    <a className="auth-brand" href="/"><img src="/blook.png" alt="Blook" /></a>
    <section className="auth-card" aria-labelledby="verify-heading">
      <p className="eyebrow">Email verification</p>
      <h1 id="verify-heading">{verified ? 'Email verified' : 'Check your email'}</h1>
      <p className="auth-intro">
        {verified
          ? signedIn
            ? 'You are signed in. Taking you to the next step of your Blook journey.'
            : 'Your email has been confirmed. Sign in to continue.'
          : <>Enter the 6-digit code sent to <strong>{email || 'your email address'}</strong>. The code expires in 15 minutes.</>}
      </p>
      {!verified && <form className="auth-form" onSubmit={verify}>
        <label htmlFor="verification-code">Verification code
          <input
            id="verification-code"
            className="auth-code-input"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            value={code}
            onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            aria-describedby="code-help"
          />
        </label>
        <span id="code-help" className="auth-field-hint">If you don&apos;t see it, check your spam folder.</span>
        {error && <p className="auth-error" role="alert">{error}</p>}
        {message && <p className="auth-message" role="status">{message}</p>}
        <button className="book-button auth-submit" type="submit" disabled={busy || code.length !== 6 || !registrationId}>
          {busy ? 'Verifying…' : 'Verify email'}
        </button>
        <button className="auth-mode-toggle" type="button" onClick={resendCode} disabled={resending || !registrationId}>
          {resending ? 'Sending…' : 'Resend code'}
        </button>
      </form>}
      {verified && <>
        {message && <p className="auth-message" role="status">{message}</p>}
        {signedIn
          ? <a className="book-button auth-submit" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }} href={target}>Continue</a>
          : <a className="book-button auth-submit" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }} href={signInUrl}>Sign in to continue</a>}
      </>}
      {paramsReady && !registrationId && !verified && <p className="auth-error" role="alert">This verification link is invalid. Return to sign up and request a new code.</p>}
      {!verified && <a className="auth-mode-toggle" href="/auth?mode=sign-up">Back to create account</a>}
    </section>
  </main>;
}
