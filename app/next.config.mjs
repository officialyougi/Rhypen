import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@rhypen/engine'],
  webpack: (config) => {
    // wallet SDKs reference optional node-only modules
    config.externals.push('pino-pretty', 'lokijs', 'encoding');
    // The Base Account SDK's node entry pulls in server wallet tooling we don't
    // use; the browser entry is all the app needs, on server render too.
    config.resolve.alias['x402-fetch'] = false; // optional add-on of the Coinbase SDK, unused
    config.resolve.alias['@stripe/stripe-js'] = false; // Privy's card on-ramp screen, unused
    config.resolve.alias['@base-org/account$'] = require.resolve('@base-org/account/browser');
    return config;
  },
};
export default nextConfig;
