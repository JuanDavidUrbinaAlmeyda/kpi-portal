import { ArrowRight } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Elevation } from '../parts/Elevation.tsx';
import { Avatar, Button, Notice, SignInLayout, TextField, usePrefs } from '../plano/index.ts';
import { REVISION } from '../revision.ts';
import { useWords } from '../words.ts';

const PASSWORD = 'demo-2026';
const PEOPLE = [
  { email: 'grace@northvale.example', name: 'Grace Lindqvist', job: 'general_manager' },
  { email: 'omar@northvale.example', name: 'Omar Haddad', job: 'safety_lead' },
] as const;

export function SignIn({ busy, error, onSignIn }: { busy: boolean; error: string | null; onSignIn: (email: string, password: string) => void }) {
  const { t, error: say } = useWords();
  const { words } = usePrefs();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSignIn(email, password);
  };
  return (
    <SignInLayout
      theme="indicators"
      revision={REVISION}
      headline={t.signIn.headline}
      visual={
        <div className="absolute inset-x-0 top-24 -bottom-10 lg:top-24 lg:bottom-28">
          <Elevation target={t.signIn.target} />
        </div>
      }
    >
      <h2 className="wide text-2xl">{words.sheets.indicators}</h2>
      <p className="mt-2 text-ink-soft">{t.signIn.intro}</p>
      <ul className="mt-6 space-y-3">
        {PEOPLE.map((p) => (
          <li key={p.email}>
            <button
              type="button"
              disabled={busy}
              onClick={() => onSignIn(p.email, PASSWORD)}
              className="group flex w-full items-center gap-3 rounded-control border border-line-strong p-3 text-left transition-colors duration-150 hover:border-accent hover:bg-accent-wash disabled:cursor-wait"
            >
              <Avatar name={p.name} size={44} />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">
                  {p.name}, {t.jobs[p.job]!.toLowerCase()}
                </span>
                <span className="block text-sm text-ink-soft">{t.signIn[p.job]}</span>
              </span>
              <ArrowRight size={18} aria-hidden className="text-accent transition-transform duration-150 group-hover:translate-x-0.5" />
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="mt-8 space-y-4 border-t border-line pt-6">
        <h3 className="font-semibold">{t.signIn.or}</h3>
        <div aria-live="polite">{error && <Notice tone="bad">{say(error)}</Notice>}</div>
        <TextField id="email" label={t.signIn.email} type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <TextField
          id="password"
          label={t.signIn.password}
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint={
            <>
              {t.signIn.hint('lucia@northvale.example')} <span className="font-mono whitespace-nowrap">{PASSWORD}</span>
            </>
          }
        />
        <Button type="submit" look="primary" className="w-full" disabled={busy}>
          {t.signIn.submit}
        </Button>
      </form>
    </SignInLayout>
  );
}
