import type { Address } from 'viem';

const env = (v: string | undefined) => (v && v.trim() ? v.trim() : undefined);

export const config = {
  rpcUrl: env(process.env.NEXT_PUBLIC_BASE_RPC_URL) ?? 'https://mainnet.base.org',
  factory: env(process.env.NEXT_PUBLIC_FACTORY_ADDRESS) as Address | undefined,
  factoryBlock: BigInt(env(process.env.NEXT_PUBLIC_FACTORY_BLOCK) ?? '0'),
  basket: (env(process.env.NEXT_PUBLIC_BASKET) ?? '').split(',').map((s) => s.trim()).filter(Boolean) as Address[],
  usdc: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' as Address, // native USDC on Base
  supabaseUrl: env(process.env.NEXT_PUBLIC_SUPABASE_URL),
  supabaseKey: env(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
  cdpProjectId: env(process.env.NEXT_PUBLIC_CDP_PROJECT_ID),
};

/** Until the contracts are deployed the app runs on clearly marked sample goals. */
export const isLive = Boolean(config.factory && config.basket.length);

export const BASKET_TICKERS = ['AAPLc', 'MSFTc', 'GOOGLc', 'AMZNc', 'NVDAc'];

export const PROFILES = [
  { id: 0, key: 'careful', name: 'Careful', blurb: 'Starts safe and moves to dollars early. Grows less, sleeps well.' },
  { id: 1, key: 'balanced', name: 'Balanced', blurb: 'Up to 70% in stocks while the date is far, all dollars by the last two weeks.' },
  { id: 2, key: 'bold', name: 'Bold', blurb: 'More growth for goals a year or more away. Still all dollars before the day.' },
] as const;
