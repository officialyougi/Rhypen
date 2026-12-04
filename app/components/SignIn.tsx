'use client';

import { useEffect, useRef, useState } from 'react';
import { useAccount, useDisconnect } from 'wagmi';
import { usePrivy } from '@privy-io/react-auth';
import { useAuthSheet } from '@/components/AuthSheet';

/** Signed out: "Create account" + "Sign in". Signed in: an avatar with a small account menu. */
export function SignIn({ compact = false }: { compact?: boolean }) {
  const { address, isConnected, connector } = useAccount();
  const { disconnect } = useDisconnect();
  const { user, authenticated, logout } = usePrivy();
  const { open } = useAuthSheet();
  const [menu, setMenu] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener('mousedown', close); return () => document.removeEventListener('mousedown', close);
  }, [menu]);

  if (isConnected && address) {
    if (!compact) return null;
    const short = `${address.slice(0, 6)}…${address.slice(-4)}`;
    const how = user?.google?.email ? `Google · ${user.google.email}` : user?.email?.address ? `Email · ${user.email.address}`
      : user?.linkedAccounts?.some((a) => a.type === 'passkey') ? 'Passkey' : connector?.name && connector.name !== 'Privy' ? connector.name : 'Wallet';
    return (
      <div ref={ref} style={{ position: 'relative' }}>
        <button type="button" aria-haspopup="menu" aria-expanded={menu} aria-label="Your account" onClick={() => setMenu(!menu)}
          style={{ width: 40, height: 40, borderRadius: 20, border: 0, background: 'var(--bloom)', color: 'var(--plum)', fontWeight: 700 }}>
          {address.slice(2, 3).toUpperCase()}
        </button>
        {menu && (
          <div role="menu" className="acct-menu">
            <p style={{ margin: 0, fontSize: 13 }} className="muted">{how}</p>
            <button type="button" role="menuitem" className="acct-item num" onClick={() => { navigator.clipboard?.writeText(address); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
              {copied ? 'Address copied' : short}
            </button>
            <button type="button" role="menuitem" className="acct-item" style={{ color: 'var(--coral)' }} onClick={async () => { setMenu(false); if (authenticated) await logout(); disconnect(); }}>Sign out</button>
          </div>
        )}
      </div>
    );
  }

  if (compact) {
    return (
      <button type="button" className="pill" style={{ background: 'var(--mango)', color: 'var(--plum)', border: 0, padding: '10px 16px' }} onClick={() => open('signin')}>
        Sign in
      </button>
    );
  }
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <button type="button" className="btn btn-mango" onClick={() => open('signup')}>Create account</button>
      <button type="button" className="btn btn-ghost" onClick={() => open('signin')}>I already have an account</button>
    </div>
  );
}
