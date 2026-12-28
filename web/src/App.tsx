import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useLocation } from 'wouter';
import { api, ApiError, type Session } from './api.ts';
import { Button, usePrefs } from './plano/index.ts';
import { SignIn } from './screens/SignIn.tsx';
import { useWords } from './words.ts';

// The charts are most of the code, and nobody needs them before signing in.
const Portal = lazy(() => import('./Portal.tsx'));

function Opening() {
  const { t } = useWords();
  return (
    <div role="status" className="min-h-dvh bg-deep">
      <span className="sr-only">{t.opening}</span>
    </div>
  );
}

export function App() {
  const { t, error: say } = useWords();
  const { words, language } = usePrefs();
  const [, navigate] = useLocation();
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = useCallback(async (action: () => Promise<Session>) => {
    setBusy(true);
    setError(null);
    try {
      const next = await action();
      setSession(next);
      return next;
    } catch (e) {
      setError(e instanceof ApiError ? e.code : 'server');
      return null;
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => void run(api.session), [run]);
  useEffect(() => void (document.title = words.sheets.indicators), [words, language]);

  const onSignedOut = useCallback(() => {
    setSession((s) => s && { ...s, user: null, areas: [] });
    setError('signed_out');
  }, []);

  if (!session) {
    if (!error) return <Opening />;
    return (
      <main className="mx-auto max-w-xl px-4 py-16">
        <h1 className="wide text-2xl">{t.couldNotOpen}</h1>
        <p className="mt-2 text-ink-soft">{say(error)}</p>
        <Button look="primary" className="mt-6" disabled={busy} onClick={() => void run(api.session)}>
          {t.tryAgain}
        </Button>
      </main>
    );
  }
  const { user } = session;
  if (!user) return <SignIn busy={busy} error={error} onSignIn={(email, password) => void run(() => api.signIn(email, password))} />;
  return (
    <Suspense fallback={<Opening />}>
      <Portal session={{ ...session, user }} onSignedOut={onSignedOut} onSignOut={() => void run(api.signOut).then(() => navigate('/'))} />
    </Suspense>
  );
}
