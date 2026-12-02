'use client';

import { useAccount, useConnect, useDisconnect } from 'wagmi';

export function SignIn({ compact = false }: { compact?: boolean }) {
  const { address, isConnected } = useAccount();
  const { connect, connectors, isPending, error } = useConnect();
  const { disconnect } = useDisconnect();
  if (isConnected && address) {
    return compact ? (
      <button type="button" onClick={() => disconnect()} aria-label="Sign out"
        style={{ width: 40, height: 40, borderRadius: 20, border: 0, background: 'var(--bloom)', color: 'var(--plum)', fontWeight: 700 }}>
        {address.slice(2, 3).toUpperCase()}
      </button>
    ) : null;
  }
  const base = connectors[0];
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <button type="button" className={compact ? 'pill' : 'btn btn-mango'} disabled={isPending || !base}
        style={compact ? { background: 'var(--mango)', color: 'var(--plum)', border: 0, padding: '10px 16px' } : undefined}
        onClick={() => base && connect({ connector: base })}>
        {isPending ? 'Opening…' : 'Sign in with passkey'}
      </button>
      {!compact && error && <p style={{ margin: 0, fontSize: 13, color: 'var(--coral)' }}>{error.message.split('\n')[0]}</p>}
    </div>
  );
}
