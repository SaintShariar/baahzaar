import { useEffect, useState, type FormEvent } from 'react';
import { useAuth, type AuthMode } from '../state/auth';
import { BrandLogo } from './Brand';

type Props = { initialMode: AuthMode; reason?: string; onClose: () => void };

const PERKS = [
  'Your watchlist, layout and drawings saved and synced across devices',
  'Price alerts delivered in real time, even when you switch symbols',
  'Paper trading with a 100,000 USDT virtual balance',
];

export default function AuthModal({ initialMode, reason, onClose }: Props) {
  const { user, login, register, continueAsGuest } = useAuth();
  const isGuest = !!user?.isGuest;
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === 'login') await login(email, password);
      else await register(name, email, password);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const guest = async () => {
    setBusy(true);
    setError(null);
    try {
      await continueAsGuest();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const isLogin = mode === 'login';
  const title = isLogin ? 'Welcome back' : isGuest ? 'Save your guest account' : 'Create your account';
  const subtitle = isLogin
    ? 'Sign in to pick up where you left off.'
    : isGuest
      ? 'Your balance, positions and order history carry over.'
      : 'Free forever. No card required.';

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="auth-modal" role="dialog" aria-modal="true" aria-label={isLogin ? 'Sign in' : 'Create account'} onMouseDown={(e) => e.stopPropagation()}>
        <aside className="auth-aside">
          <BrandLogo className="auth-logo" />
          <h2>Trade smarter at the Baahzaar.</h2>
          <ul>
            {PERKS.map((p) => (
              <li key={p}>
                <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 10.5l3.5 3.5L15 7" />
                </svg>
                {p}
              </li>
            ))}
          </ul>
          <span className="auth-foot">an OSRU Group company</span>
        </aside>

        <form className="auth-form" onSubmit={submit} noValidate>
          <button type="button" className="icon-btn auth-close" onClick={onClose} aria-label="Close">
            ×
          </button>
          <h3>{title}</h3>
          <p className="muted">{reason ?? subtitle}</p>

          {!isLogin && (
            <label className="field">
              <span>Name</span>
              <input autoFocus value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="Ada Lovelace" />
            </label>
          )}
          <label className="field">
            <span>Email</span>
            <input
              autoFocus={isLogin}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              placeholder="you@example.com"
            />
          </label>
          <label className="field">
            <span>Password</span>
            <div className="input-affix">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={isLogin ? 'current-password' : 'new-password'}
                placeholder={isLogin ? '••••••••' : 'At least 8 characters'}
              />
              <button type="button" className="affix-btn" onClick={() => setShowPassword((s) => !s)}>
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </label>

          {error && <div className="form-error">{error}</div>}

          <button className="btn primary block" disabled={busy}>
            {busy ? <span className="spinner" /> : isLogin ? 'Sign in' : isGuest ? 'Save account' : 'Create account'}
          </button>

          {!user && (
            <>
              <div className="auth-or">
                <span>or</span>
              </div>
              <button type="button" className="btn ghost block guest-btn" disabled={busy} onClick={guest}>
                Continue as guest
              </button>
              <p className="muted small center guest-note">Paper trade instantly with $100,000. No email needed.</p>
            </>
          )}

          <p className="muted center">
            {isLogin ? 'New to Baahzaar?' : 'Already have an account?'}{' '}
            <button
              type="button"
              className="link"
              onClick={() => {
                setMode(isLogin ? 'register' : 'login');
                setError(null);
              }}
            >
              {isLogin ? 'Create an account' : 'Sign in'}
            </button>
          </p>
        </form>
      </div>
    </div>
  );
}
