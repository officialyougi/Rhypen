'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { WagmiProvider, createConfig, http } from 'wagmi';
import { base } from 'wagmi/chains';
import { baseAccount } from 'wagmi/connectors/baseAccount';
import { config } from '@/lib/config';

export const wagmiConfig = createConfig({
  chains: [base],
  connectors: [baseAccount({ appName: 'Rhypen', appLogoUrl: 'https://rhypen.app/icon.svg' })],
  transports: { [base.id]: http(config.rpcUrl) },
  ssr: true,
});

export function Providers({ children }: { children: React.ReactNode }) {
  const [qc] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 15_000 } } }));
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    </WagmiProvider>
  );
}
