'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { http } from 'wagmi';
import { base } from 'wagmi/chains';
import { PrivyProvider } from '@privy-io/react-auth';
import { WagmiProvider, createConfig } from '@privy-io/wagmi';
import { AuthProvider } from '@/components/AuthSheet';
import { config } from '@/lib/config';

// Sign-in (email, Google, passkey, any wallet) runs on Privy, which works on networks
// that block Coinbase-run hosts. Chain reads go through rhypen.xyz/api/rpc for the same reason.
const rpc = typeof window === 'undefined' ? config.rpcUrl : `${window.location.origin}/api/rpc`;

export const wagmiConfig = createConfig({
  chains: [base],
  transports: { [base.id]: http(rpc, { batch: true }) },
  ssr: true,
});

export function Providers({ children }: { children: React.ReactNode }) {
  const [qc] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 15_000 } } }));
  return (
    <PrivyProvider
      appId={config.privyAppId}
      config={{
        loginMethods: ['email', 'google', 'passkey', 'wallet'],
        appearance: {
          theme: '#1B1026',
          accentColor: '#FFA23A',
          logo: 'https://www.rhypen.xyz/icon.svg',
          landingHeader: 'Welcome to Rhypen',
          walletList: ['metamask', 'detected_ethereum_wallets', 'wallet_connect'],
        },
        embeddedWallets: { ethereum: { createOnLogin: 'users-without-wallets' } },
        defaultChain: base,
        supportedChains: [base],
      }}
    >
      <QueryClientProvider client={qc}>
        <WagmiProvider config={wagmiConfig}>
          <AuthProvider>{children}</AuthProvider>
        </WagmiProvider>
      </QueryClientProvider>
    </PrivyProvider>
  );
}
