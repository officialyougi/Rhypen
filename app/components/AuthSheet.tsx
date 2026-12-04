'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useAccount } from 'wagmi';
import { useConnectWallet, useCreateWallet, useLoginWithEmail, useLoginWithOAuth, useLoginWithPasskey, usePrivy, useSignupWithPasskey, useWallets } from '@privy-io/react-auth';
import { useSetActiveWallet } from '@privy-io/wagmi';
import { Mark } from '@/components/brand';
import { config, PRIVY_UNSET } from '@/lib/config';

type Mode = 'signup' | 'signin';
const Ctx = createContext<{ open: (m?: Mode) => void }>({ open: () => {} });
export const useAuthSheet = () => useContext(Ctx);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<Mode | null>(null);
  const open = useCallback((m: Mode = 'signup') => setMode(m), []);
  const close = useCallback(() => setMode(null), []);
  return (
    <Ctx.Provider value={{ open }}>
      <WalletBridge />
      {children}
      {mode && <Sheet mode={mode} setMode={setMode} onClose={close} />}
    </Ctx.Provider>
  );
}

/** Once someone is signed in, make sure they have a wallet (create one if needed) and hand it to the app. */
function WalletBridge() {
  const { isConnected } = useAccount();
  const { authenticated } = usePrivy();
  const { wallets, ready } = useWallets();
  const { createWallet } = useCreateWallet();
  const { setActiveWallet } = useSetActiveWallet();
  const creating = useRef(false);
  useEffect(() => {
    if (!authenticated || isConnected || !ready) return;
    if (wallets.length === 0) {
      if (creating.current) return;
      creating.current = true;
      createWallet().catch((e) => console.warn('[rhypen] wallet', e)).finally(() => { creating.current = false; });
      return;
    }
    const w = wallets.find((x) => x.walletClientType === 'privy') ?? wallets[0];
    setActiveWallet(w).catch((e) => console.warn('[rhypen] activate', e));
  }, [authenticated, isConnected, ready, wallets]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function Sheet({ mode, setMode, onClose }: { mode: Mode; setMode: (m: Mode) => void; onClose: () => void }) {
  const { isConnected } = useAccount();
  const { sendCode, loginWithCode } = useLoginWithEmail();
  const { initOAuth } = useLoginWithOAuth();
  const { loginWithPasskey } = useLoginWithPasskey();
  const { signupWithPasskey } = useSignupWithPasskey();
  const { connectWallet } = useConnectWallet();
  const [step, setStep] = useState<'pick' | 'code'>('pick');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const { authenticated } = usePrivy();

  useEffect(() => { if (isConnected) onClose(); }, [isConnected, onClose]);
  useEffect(() => { if (authenticated && !isConnected) setBusy('wallet'); }, [authenticated, isConnected]);

  // Never leave someone stuck on a spinner.
  useEffect(() => {
    if (!authenticated || isConnected) return;
    const t = setTimeout(() => { setBusy(null); setErr('Your account is ready, but setting up its wallet is taking long. Refresh the page and sign in again.'); }, 25_000);
    return () => clearTimeout(t);
  }, [authenticated, isConnected]);
  useEffect(() => { if (step === 'code') codeRef.current?.focus(); }, [step]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  const fail = (e: unknown) => setErr(config.privyAppId === PRIVY_UNSET ? 'Sign-up opens in a few hours. Please check back soon.' : friendly((e as Error)?.message ?? ''));

  const submitEmail = async (e?: React.FormEvent) => {
    e?.preventDefault(); setErr(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setErr('Enter a valid email address.'); return; }
    setBusy('email');
    try { await sendCode({ email: email.trim() }); setStep('code'); } catch (x) { fail(x); } finally { setBusy(null); }
  };
  const verify = async (e?: React.FormEvent) => {
    e?.preventDefault(); setErr(null);
    if (code.length < 6) return;
    setBusy('verify');
    // the wallet is created right after; the sheet closes itself once it's connected
    try { await loginWithCode({ code }); } catch (x) { fail(x); setBusy(null); }
  };
  const google = async () => {
    setErr(null); setBusy('google');
    try { await initOAuth({ provider: 'google' }); } catch (x) { fail(x); setBusy(null); }
  };
  const passkey = async () => {
    setErr(null); setBusy('passkey');
    try { await (mode === 'signup' ? signupWithPasskey() : loginWithPasskey()); } catch (x) { fail(x); setBusy(null); }
  };
  const wallet = () => { onClose(); connectWallet(); };

  return (
    <div className="sheet-backdrop" role="presentation" onClick={onClose}>
      <div className="sheet rise-in" role="dialog" aria-modal="true" aria-labelledby="auth-title" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="sheet-close" aria-label="Close" onClick={onClose}>×</button>
        <Mark size={40} />

        {step === 'pick' ? (
          <>
            <h2 id="auth-title" className="display" style={{ margin: '14px 0 4px', fontSize: 30, fontWeight: 600, lineHeight: 1.05 }}>
              {mode === 'signup' ? 'Create your account' : 'Welcome back'}
            </h2>
            <p className="muted" style={{ margin: '0 0 18px', fontSize: 15 }}>
              {mode === 'signup' ? 'Takes under a minute. No seed phrase, no bank needed.' : 'Sign in the same way you signed up.'}
            </p>

            <form onSubmit={submitEmail} style={{ display: 'grid', gap: 10 }}>
              <label htmlFor="auth-email" className="sr-only">Email</label>
              <input id="auth-email" className="input" type="email" autoComplete="email" inputMode="email" placeholder="you@email.com"
                value={email} onChange={(e) => setEmail(e.target.value)} />
              <button type="submit" className="btn btn-mango" disabled={!!busy}>{busy === 'email' ? 'Sending code…' : 'Continue with email'}</button>
            </form>

            <button type="button" className="btn auth-alt" style={{ marginTop: 10 }} disabled={!!busy} onClick={google}>
              <GoogleIcon /> {busy === 'google' ? 'Opening Google…' : 'Continue with Google'}
            </button>

            <div className="auth-or"><span>or</span></div>

            <div style={{ display: 'grid', gap: 8 }}>
              <button type="button" className="auth-row" disabled={!!busy} onClick={passkey}>
                <span className="auth-ico"><KeyIcon /></span>
                <span><b>{busy === 'passkey' ? 'Waiting for your device…' : mode === 'signup' ? 'Create a passkey' : 'Use my passkey'}</b><small>Face ID, fingerprint or screen lock</small></span>
              </button>
              <button type="button" className="auth-row" disabled={!!busy} onClick={wallet}>
                <span className="auth-ico"><WalletIcon /></span>
                <span><b>Connect a wallet</b><small>MetaMask or any wallet you already use</small></span>
              </button>
            </div>

            {err && <p className="auth-err" role="alert">{err}</p>}

            <p className="muted" style={{ margin: '16px 0 0', fontSize: 14, textAlign: 'center' }}>
              {mode === 'signup' ? <>Already have an account? <button type="button" className="link" onClick={() => { setMode('signin'); setErr(null); }}>Sign in</button></>
                : <>New to Rhypen? <button type="button" className="link" onClick={() => { setMode('signup'); setErr(null); }}>Create an account</button></>}
            </p>
            <p className="notice" style={{ margin: '10px 0 0', textAlign: 'center' }}>By continuing you confirm you’re not a US person.</p>
          </>
        ) : (
          <>
            <h2 id="auth-title" className="display" style={{ margin: '14px 0 4px', fontSize: 30, fontWeight: 600, lineHeight: 1.05 }}>Check your email</h2>
            <p className="muted" style={{ margin: '0 0 18px', fontSize: 15 }}>We sent a 6-digit code to <b style={{ color: 'var(--pulp)' }}>{email}</b>. It can take a minute; check spam too.</p>
            <form onSubmit={verify} style={{ display: 'grid', gap: 10 }}>
              <label htmlFor="auth-code" className="sr-only">6-digit code</label>
              <input id="auth-code" ref={codeRef} className="input num" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="••••••"
                style={{ fontSize: 26, letterSpacing: 10, textAlign: 'center' }}
                value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
              <button type="submit" className="btn btn-mango" disabled={code.length < 6 || !!busy}>{busy === 'wallet' ? 'Setting up your account…' : busy === 'verify' ? 'Signing you in…' : 'Verify'}</button>
            </form>
            {err && <p className="auth-err" role="alert">{err}</p>}
            <p className="muted" style={{ margin: '16px 0 0', fontSize: 14, textAlign: 'center' }}>
              Wrong email? <button type="button" className="link" onClick={() => { setStep('pick'); setCode(''); setErr(null); }}>Go back</button>
              {' · '}<button type="button" className="link" disabled={!!busy} onClick={() => { setCode(''); submitEmail(); }}>Send a new code</button>
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function friendly(m: string) {
  const s = m.split('\n')[0];
  if (!s) return 'Something went wrong. Try again.';
  if (/invalid.*code|incorrect|expired/i.test(s)) return 'That code didn’t work. Check it, or send a new one.';
  if (/reject|denied|cancel|abort|not allowed/i.test(s)) return 'You closed the request. Try again when you’re ready.';
  if (/network|fetch|failed to/i.test(s)) return 'We couldn’t reach the sign-in service. Check your connection and try again.';
  return s;
}

const GoogleIcon = () => (
  <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
);
const KeyIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M15 8l2 2"/></svg>
);
const WalletIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18M16 15h2"/></svg>
);
