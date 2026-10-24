import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, KeyRound, LogIn, UserPlus } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { friendlyError, isDemo } from '../services';
import { DEMO_ADMIN, DEMO_GUEST } from '../services/localBackend';
import { Logo, SmartImage } from '../components/ui';
import { FEATURED } from '../data/featured';

function safeNext(raw: string | null) {
  return raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/';
}

function AuthShell({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  const photo = FEATURED.find((f) => f.id === 'f-rambagh-palace-jaipur')?.photos[0];
  return (
    <div className="grid min-h-[calc(100vh-64px)] lg:grid-cols-2">
      <div className="relative hidden lg:block">
        <SmartImage src={photo?.url} alt="Rambagh Palace, Jaipur" className="absolute inset-0 h-full w-full" />
        <div className="absolute inset-0 bg-gradient-to-t from-neel-950/90 via-neel-950/30 to-neel-950/10" />
        <div className="absolute inset-x-0 bottom-0 p-10 text-white">
          <p className="font-display text-5xl leading-none">Aaiye, padhariye.</p>
          <p className="mt-3 max-w-md text-neel-100">Welcome in. Your trips, saved stays and bookings stay with your account on any device.</p>
          <p className="mt-6 text-xs text-neel-300">Rambagh Palace, Jaipur · {photo?.credit}</p>
        </div>
      </div>
      <div className="flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          <div className="lg:hidden">
            <Logo />
          </div>
          <h1 className="mt-6 text-3xl font-extrabold tracking-tight lg:mt-0">{title}</h1>
          <p className="mt-1 text-ink-muted">{sub}</p>
          <div className="mt-8">{children}</div>
        </div>
      </div>
    </div>
  );
}

function GoogleButton({ onDone }: { onDone: () => void }) {
  const { signInWithGoogle } = useAuth();
  const [busy, setBusy] = useState(false);
  if (isDemo) return null;
  return (
    <>
      <button
        type="button"
        className="btn-ghost w-full py-3"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await signInWithGoogle();
            onDone();
          } catch (err) {
            toast.error(friendlyError(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden>
          <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
          <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
          <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
        </svg>
        Continue with Google
      </button>
      <div className="my-6 flex items-center gap-3 text-sm text-ink-faint">
        <span className="h-px flex-1 bg-line" /> or use email <span className="h-px flex-1 bg-line" />
      </div>
    </>
  );
}

function PasswordField({ id, value, onChange, label, autoComplete }: { id: string; value: string; onChange: (v: string) => void; label: string; autoComplete: string }) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          className="field pr-11"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          required
          minLength={6}
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-ink-muted hover:bg-neel-50"
          aria-label={show ? 'Hide password' : 'Show password'}
        >
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}

export function Login() {
  const { signIn, resetPassword, user } = useAuth();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const next = safeNext(params.get('next'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetMode, setResetMode] = useState(false);

  if (user && !busy) return <Navigate to={next} replace />;

  const done = () => {
    toast.success('Logged in');
    nav(next, { replace: true });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (resetMode) {
        await resetPassword(email);
        toast.success(isDemo ? 'Demo mode: no email is sent. Use the demo password.' : `Password reset link sent to ${email}`);
        setResetMode(false);
      } else {
        await signIn(email, password);
        done();
      }
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title={resetMode ? 'Reset your password' : 'Log in'} sub={resetMode ? 'We’ll email you a link to set a new password.' : 'Pick up where you left off.'}>
      {!resetMode && <GoogleButton onDone={done} />}
      <form onSubmit={submit} className="space-y-4" noValidate={false}>
        <div>
          <label htmlFor="email" className="label">
            Email
          </label>
          <input id="email" type="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </div>
        {!resetMode && <PasswordField id="password" label="Password" value={password} onChange={setPassword} autoComplete="current-password" />}
        {error && (
          <p className="rounded-lg bg-sindoor-50 px-3 py-2 text-sm text-sindoor" role="alert">
            {error}
          </p>
        )}
        <button className="btn-primary w-full py-3 text-base" disabled={busy}>
          {resetMode ? <KeyRound className="h-4 w-4" /> : <LogIn className="h-4 w-4" />}
          {busy ? 'Please wait…' : resetMode ? 'Send reset link' : 'Log in'}
        </button>
      </form>
      <div className="mt-4 flex items-center justify-between text-sm">
        <button className="font-semibold text-neel hover:underline" onClick={() => setResetMode((m) => !m)}>
          {resetMode ? 'Back to log in' : 'Forgot password?'}
        </button>
        <Link to={`/signup?next=${encodeURIComponent(next)}`} className="font-semibold text-neel hover:underline">
          Create an account
        </Link>
      </div>

      {isDemo && !resetMode && (
        <div className="mt-8 rounded-xl border border-dashed border-neel-300 bg-neel-50 p-4 text-sm">
          <p className="font-bold text-neel">Demo accounts</p>
          <p className="mt-1 text-ink-soft">Data stays in this browser until you connect Firebase.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              className="btn-dark py-2 text-sm"
              onClick={() => {
                setEmail(DEMO_ADMIN.email);
                setPassword(DEMO_ADMIN.password);
              }}
            >
              Fill admin login
            </button>
            <button
              className="btn-ghost py-2 text-sm"
              onClick={() => {
                setEmail(DEMO_GUEST.email);
                setPassword(DEMO_GUEST.password);
              }}
            >
              Fill guest login
            </button>
          </div>
        </div>
      )}
    </AuthShell>
  );
}

export function Signup() {
  const { signUp, user } = useAuth();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const next = safeNext(params.get('next'));
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (user && !busy) return <Navigate to={next} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return setError('Enter your full name.');
    if (password !== confirm) return setError('The two passwords don’t match.');
    setBusy(true);
    setError(null);
    try {
      const u = await signUp(name, email, password);
      toast.success(u.role === 'admin' ? 'Admin account created' : `Welcome, ${u.name.split(' ')[0]}`);
      nav(u.role === 'admin' && next === '/' ? '/admin' : next, { replace: true });
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Create your account" sub="Book faster and keep every trip in one place.">
      <GoogleButton
        onDone={() => {
          toast.success('Signed in');
          nav(next, { replace: true });
        }}
      />
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="name" className="label">
            Full name
          </label>
          <input id="name" className="field" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
        </div>
        <div>
          <label htmlFor="email" className="label">
            Email
          </label>
          <input id="email" type="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </div>
        <PasswordField id="password" label="Password (6+ characters)" value={password} onChange={setPassword} autoComplete="new-password" />
        <PasswordField id="confirm" label="Confirm password" value={confirm} onChange={setConfirm} autoComplete="new-password" />
        {error && (
          <p className="rounded-lg bg-sindoor-50 px-3 py-2 text-sm text-sindoor" role="alert">
            {error}
          </p>
        )}
        <button className="btn-primary w-full py-3 text-base" disabled={busy}>
          <UserPlus className="h-4 w-4" /> {busy ? 'Creating account…' : 'Create account'}
        </button>
      </form>
      <p className="mt-4 text-sm text-ink-muted">
        Already have an account?{' '}
        <Link to={`/login?next=${encodeURIComponent(next)}`} className="font-semibold text-neel hover:underline">
          Log in
        </Link>
      </p>
    </AuthShell>
  );
}
