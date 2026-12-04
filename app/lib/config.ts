import type { Address } from 'viem';

const env = (v: string | undefined) => (v && v.trim() ? v.trim() : undefined);
// A Privy app ID is always 25 characters; anything else (a typo, quotes, the secret) is ignored.
const privyId = env(process.env.NEXT_PUBLIC_PRIVY_APP_ID)?.replace(/^["']|["']$/g, '');

// Privy needs a 25-character app ID even to render; PRIVY_UNSET marks a build without one.
export const PRIVY_UNSET = 'rhypen-privy-app-id-unset';
export const config = {
  rpcUrl: env(process.env.NEXT_PUBLIC_BASE_RPC_URL) ?? 'https://mainnet.base.org',
  factory: env(process.env.NEXT_PUBLIC_FACTORY_ADDRESS) as Address | undefined,
  factoryBlock: BigInt(env(process.env.NEXT_PUBLIC_FACTORY_BLOCK) ?? '0'),
  // AAPLc, MSFTc, GOOGLc, AMZNc, NVDAc on Base (base.org/stocks)
  basket: (env(process.env.NEXT_PUBLIC_BASKET) ?? '0xb200000000000000000000C2e324d24d7eEcd1fb,0xB200000000000000000000Ab99cFa739E253872B,0xb2000000000000000000002D0BA3164cc74f58B7,0xb200000000000000000000d9192b6B456483C2E8,0xb20000000000000000000078ee7ce2fE4908108C').split(',').map((s) => s.trim()).filter(Boolean) as Address[],
  usdc: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' as Address, // native USDC on Base
  supabaseUrl: env(process.env.NEXT_PUBLIC_SUPABASE_URL),
  supabaseKey: env(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
  cdpProjectId: env(process.env.NEXT_PUBLIC_CDP_PROJECT_ID),
  privyAppId: privyId && /^[a-z0-9]{25}$/.test(privyId) ? privyId : 'cmx91wqcj015t0gjvhfrvsupb', // public app ID, safe to ship
};

/** Before launch: signed-out visitors see example goals; signed-in users reserve theirs. */
export const isLive = Boolean(config.factory && config.basket.length);

export const BASKET_TICKERS = ['AAPLc', 'MSFTc', 'GOOGLc', 'AMZNc', 'NVDAc'];

export const PROFILES = [
  { id: 0, key: 'careful', name: 'Careful', blurb: 'Starts safe and moves to dollars early. Grows less, sleeps well.' },
  { id: 1, key: 'balanced', name: 'Balanced', blurb: 'Up to 70% in stocks while the date is far, all dollars by the last two weeks.' },
  { id: 2, key: 'bold', name: 'Bold', blurb: 'More growth for goals a year or more away. Still all dollars before the day.' },
] as const;
