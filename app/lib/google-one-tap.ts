type GoogleCredential = { credential: string };
type GooglePromptNotification = { isNotDisplayed(): boolean };

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize(options: { client_id: string; callback(response: GoogleCredential): void }): void;
          prompt(callback?: (notification: GooglePromptNotification) => void): void;
        };
      };
    };
  }
}

function loadGoogleIdentity() {
  if (window.google?.accounts.id) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-blook-google-identity]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Google sign-in could not load.')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.blookGoogleIdentity = 'true';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Google sign-in could not load.'));
    document.head.appendChild(script);
  });
}

export async function showGoogleOneTap(clientId: string, onSignedIn: () => void, onUnavailable: () => void, onError: (message: string) => void) {
  try {
    await loadGoogleIdentity();
    if (!window.google?.accounts.id) throw new Error('Google sign-in could not start.');
    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: async ({ credential }) => {
        try {
          const response = await fetch('/api/auth/sign-in/social', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ provider: 'google', idToken: { token: credential }, callbackURL: `${window.location.origin}/auth/continue` }),
          });
          const result = await response.json().catch(() => null) as { message?: string; error?: { message?: string } } | null;
          if (!response.ok) throw new Error(result?.message ?? result?.error?.message ?? 'Google sign-in failed.');
          onSignedIn();
        } catch (error) { onError(error instanceof Error ? error.message : 'Google sign-in failed.'); }
      },
    });
    window.google.accounts.id.prompt(notification => { if (notification.isNotDisplayed()) onUnavailable(); });
  } catch (error) { onError(error instanceof Error ? error.message : 'Google sign-in could not start.'); }
}
