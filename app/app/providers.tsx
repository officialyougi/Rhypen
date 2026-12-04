'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { WagmiProvider, createConfig, http, type CreateConnectorFn } from 'wagmi';
import { base } from 'wagmi/chains';
import { baseAccount } from 'wagmi/connectors/baseAccount';
import { injected } from 'wagmi/connectors/injected';
import { createCDPEmbeddedWalletConnector } from '@coinbase/cdp-wagmi';
import { AuthProvider } from '@/components/AuthSheet';
import { config } from '@/lib/config';

// Email and Google accounts: a Coinbase embedded smart wallet, created on first sign-in.
// No seed phrase; the user signs in with a one-time code or their Google account.
export const CDP_CONNECTOR_ID = 'cdp-embedded-wallet';
const cdp: CreateConnectorFn | null = typeof window === 'undefined' ? null : createCDPEmbeddedWalletConnector({
  cdpConfig: {
    projectId: config.cdpProjectId ?? 'a795fc42-8490-4e81-a5ac-f243ffc0db5f',
    ethereum: { createOnLogin: 'smart' },
    disableAnalytics: true,
  },
  providerConfig: { chains: [base], transports: { [base.id]: http(config.rpcUrl) } },
}) as unknown as CreateConnectorFn;

export const wagmiConfig = createConfig({
  chains: [base],
  connectors: [
    ...(cdp ? [cdp] : []),
    // Passkey: Base Account (Face ID, fingerprint or the Base app).
    baseAccount({ appName: 'Rhypen', appLogoUrl: 'https://rhypen.xyz/icon.svg' }),
    // Any browser wallet; MetaMask, Rabby, Coinbase Wallet etc. are also discovered automatically (EIP-6963).
    injected({ shimDisconnect: true }),
  ],
  transports: { [base.id]: http(config.rpcUrl) },
  ssr: true,
});

export function Providers({ children }: { children: React.ReactNode }) {
  const [qc] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 15_000 } } }));
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={qc}>
        <AuthProvider>{children}</AuthProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
