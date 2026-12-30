import { useState, type FormEvent } from 'react';
import { Languages, Lock, Mail, Moon, Sun, User } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useI18n } from '../lib/i18n';
import { useTheme } from '../lib/theme';
import { Monogram } from '../components/Logo';
import { Button, Input } from '../components/ui';
import { STAGES } from '../lib/constants';

export default function Login() {
  const { t, lang, setLang } = useI18n();
  const { theme, toggle } = useTheme();
  const [mode, setMode] = useState<'in' | 'up' | 'reset'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      if (mode === 'in') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === 'up') {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: name }, emailRedirectTo: window.location.origin } });
        if (error) throw error;
        if (!data.session) setMsg({ ok: true, text: 'Account created. Check your email to confirm, then sign in.' });
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/settings` });
        if (error) throw error;
        setMsg({ ok: true, text: 'Password reset link sent. Check your inbox.' });
      }
    } catch (err) { setMsg({ ok: false, text: (err as Error).message }); }
    finally { setBusy(false); }
  };

  return (
    <div className="flex min-h-[100dvh] bg-white dark:bg-navy-950">
      {/* Brand panel */}
      <div className="relative hidden w-1/2 overflow-hidden bg-navy-900 lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="absolute -end-24 -top-24 h-96 w-96 rounded-full bg-brand-red/20 blur-3xl" />
        <div className="absolute -bottom-32 -start-16 h-96 w-96 rounded-full bg-navy-500/30 blur-3xl" />
        <div className="relative flex items-center gap-3"><Monogram size={52} /><div><div className="font-display text-2xl font-bold text-white">Dennis Sleeba</div><div className="text-xs font-semibold uppercase tracking-[0.25em] text-red-300">Sales Pipeline</div></div></div>
        <div className="relative">
          <h1 className="font-display text-5xl font-bold leading-tight text-white">Connect.<br />Follow Up.<br /><span className="text-brand-red">Convert.</span> Grow.</h1>
          <p className="mt-5 max-w-md text-slate-300">Business development for interior fit-out, MEP, civil works and general contracting across Saudi Arabia and the GCC.</p>
        </div>
        <div className="relative flex flex-wrap gap-1.5">
          {STAGES.slice(0, 15).map((s) => <span key={s.key} className="h-1.5 flex-1 rounded-full" style={{ background: s.color, opacity: 0.85 }} title={s.en} />)}
        </div>
      </div>

      {/* Form */}
      <div className="flex flex-1 flex-col">
        <div className="flex justify-end gap-1 p-4">
          <button onClick={() => setLang(lang === 'en' ? 'ar' : 'en')} className="flex items-center gap-1 rounded-lg p-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-navy-800"><Languages className="h-4 w-4" />{t('language')}</button>
          <button onClick={toggle} className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-navy-800">{theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}</button>
        </div>
        <div className="flex flex-1 items-center justify-center px-6 pb-16">
          <form onSubmit={submit} className="w-full max-w-sm">
            <div className="mb-8 flex flex-col items-center text-center lg:hidden">
              <Monogram size={64} />
              <div className="mt-3 font-display text-2xl font-bold text-navy-900 dark:text-white">{t('appName')}</div>
              <div className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-red">{t('tagline')}</div>
            </div>
            <h2 className="text-2xl font-bold text-navy-900 dark:text-white">{mode === 'in' ? 'Welcome back' : mode === 'up' ? 'Create your account' : 'Reset password'}</h2>
            <p className="mb-6 mt-1 text-sm text-slate-500">{mode === 'in' ? 'Sign in to your sales workspace.' : mode === 'up' ? 'The first account becomes the administrator.' : 'We will email you a reset link.'}</p>
            <div className="space-y-3">
              {mode === 'up' && <div className="relative"><User className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input className="ps-9" placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} required /></div>}
              <div className="relative"><Mail className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input className="ps-9" type="email" placeholder="Email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
              {mode !== 'reset' && <div className="relative"><Lock className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input className="ps-9" type="password" placeholder="Password" minLength={8} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} required /></div>}
            </div>
            {msg && <p className={`mt-3 rounded-lg px-3 py-2 text-sm ${msg.ok ? 'bg-green-50 text-green-800 dark:bg-green-950 dark:text-green-200' : 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-200'}`}>{msg.text}</p>}
            <Button type="submit" variant="primary" className="mt-5 w-full !py-2.5" loading={busy}>{mode === 'in' ? t('signIn') : mode === 'up' ? 'Create account' : 'Send reset link'}</Button>
            <div className="mt-5 flex justify-between text-sm">
              {mode !== 'in' ? <button type="button" className="text-navy-700 hover:underline dark:text-sky-300" onClick={() => setMode('in')}>Back to sign in</button>
                : <button type="button" className="text-navy-700 hover:underline dark:text-sky-300" onClick={() => setMode('up')}>Create account</button>}
              {mode === 'in' && <button type="button" className="text-slate-500 hover:underline" onClick={() => setMode('reset')}>Forgot password?</button>}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
