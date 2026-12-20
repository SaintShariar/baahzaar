import type { ReactNode } from 'react';
import { useAuth } from '../state/auth';
import { useToast } from '../state/toast';

type Props = { icon: ReactNode; title: string; body: string; reason: string };

export default function SignInPrompt({ icon, title, body, reason }: Props) {
  const { openAuth, continueAsGuest } = useAuth();
  const toast = useToast();
  return (
    <div className="signin-prompt">
      <div className="signin-icon">
        <svg width="34" height="34" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.5">
          {icon}
        </svg>
      </div>
      <h4>{title}</h4>
      <p className="muted">{body}</p>
      <button className="btn primary" onClick={() => openAuth('register', reason)}>
        Create free account
      </button>
      <button className="link" onClick={() => openAuth('login', reason)}>
        I already have an account
      </button>
      <button className="link" onClick={() => continueAsGuest().catch((e) => toast({ kind: 'error', title: (e as Error).message }))}>
        Continue as guest
      </button>
    </div>
  );
}
