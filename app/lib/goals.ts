'use client';

import { useQuery } from '@tanstack/react-query';
import { createClient } from '@supabase/supabase-js';
import { formatUnits, type Address } from 'viem';
import { useAccount, usePublicClient } from 'wagmi';
import { PROFILES, config, isLive } from './config';
import { factoryAbi, vaultAbi, erc20Abi } from './abi';
import { asGoal, useReservations } from './reserve';
import type { Profile } from '@rhypen/engine';

export interface Goal {
  id: string;
  name: string;
  target: number;
  dueAt: number;
  createdAt: number;
  profile: Profile;
  usdc: number;      // safe in dollars
  stocks: number;    // growing in stocks (incl. posted collateral)
  debt: number;
  value: number;
  paid: boolean;
  robotOn: boolean;
  recipient?: string;
  sample?: boolean;
  /** Saved on the early list; becomes a real vault once the user's spot opens. */
  reserved?: boolean;
}

const d = (y: number, m: number, day: number) => Date.UTC(y, m - 1, day, 12);

export const SAMPLE_GOALS: Goal[] = [
  { id: 'rent', name: 'Rent 2027', target: 2400, dueAt: d(2027, 9, 1), createdAt: d(2026, 9, 1), profile: 'balanced', usdc: 650, stocks: 890, debt: 0, value: 1540, paid: false, robotOn: true, sample: true },
  { id: 'fees', name: 'School fees', target: 800, dueAt: d(2027, 1, 12), createdAt: d(2026, 8, 25), profile: 'careful', usdc: 690, stocks: 46, debt: 0, value: 736, paid: false, robotOn: true, sample: true },
  { id: 'laptop', name: 'New laptop', target: 1500, dueAt: d(2028, 2, 1), createdAt: d(2026, 10, 2), profile: 'bold', usdc: 55, stocks: 215, debt: 0, value: 270, paid: false, robotOn: true, sample: true },
];

export const SAMPLE_ACTIVITY = [
  { at: '2 Dec', title: 'Payday deposit', detail: 'Your weekly $50 arrived.', amount: '+$50.00', tone: 'sprout' },
  { at: '1 Dec', title: 'Moved $40 into dollars', detail: 'Date is getting closer: moving toward 58% stocks, a step at a time.', amount: '$40.00', tone: 'mango' },
  { at: '24 Nov', title: 'Grew $18.20', detail: 'Apple and Microsoft had a good week.', amount: '+$18.20', tone: 'sprout' },
  { at: '17 Nov', title: 'Rebalance skipped', detail: 'US market closed for the weekend. Tried again Monday.', amount: '', tone: 'bloom' },
];

export const supabase = config.supabaseUrl && config.supabaseKey ? createClient(config.supabaseUrl, config.supabaseKey) : null;

const usd = (v: bigint) => Number(formatUnits(v, 6));

export function useGoals() {
  const { address } = useAccount();
  const client = usePublicClient();
  const live = isLive && !!address && !!client;
  const q = useQuery({
    queryKey: ['goals', address, live],
    enabled: live,
    refetchInterval: 30_000,
    queryFn: async (): Promise<Goal[]> => {
      if (!client || !address || !config.factory) return [];
      const vaults = (await client.readContract({ address: config.factory, abi: factoryAbi, functionName: 'goalsOf', args: [address] })) as Address[];
      if (!vaults.length) return [];
      const logs = await client.getContractEvents({ address: config.factory, abi: factoryAbi, eventName: 'GoalCreated', args: { owner: address }, fromBlock: config.factoryBlock });
      const names = new Map(logs.map((l) => [String(l.args.vault).toLowerCase(), String(l.args.name)]));
      const fns = ['target', 'dueDate', 'profile', 'paid', 'operatorEnabled', 'recipient', 'totalValue', 'debt'] as const;
      const calls = vaults.flatMap((v) => [
        ...fns.map((fn) => ({ address: v, abi: vaultAbi, functionName: fn })),
        { address: config.usdc, abi: erc20Abi, functionName: 'balanceOf', args: [v] },
      ]);
      const res = (await client.multicall({ contracts: calls as never, allowFailure: true })) as unknown as { result?: unknown }[];
      const per = fns.length + 1;
      return vaults.map((v, i) => {
        const r = res.slice(i * per, (i + 1) * per).map((x) => x.result);
        const [target, due, profile, paid, robot, recipient, total, debt, cash] = r as [bigint, bigint, number, boolean, boolean, string, bigint, bigint, bigint];
        const value = usd(total ?? 0n);
        const dollars = usd(cash ?? 0n);
        const owed = usd(debt ?? 0n);
        return {
          id: v,
          name: names.get(v.toLowerCase()) ?? 'My goal',
          target: usd(target ?? 0n),
          dueAt: Number(due ?? 0n) * 1000,
          createdAt: Date.now(),
          profile: PROFILES[Number(profile ?? 1)]?.key ?? 'balanced',
          usdc: dollars,
          stocks: Math.max(0, value + owed - dollars),
          debt: owed,
          value,
          paid: Boolean(paid),
          robotOn: Boolean(robot),
          recipient,
        };
      });
    },
  });
  const reserved = useReservations(address);
  if (!isLive) {
    if (address) return { goals: reserved.map(asGoal), sample: false, loading: false, refetch: q.refetch };
    return { goals: SAMPLE_GOALS, sample: true, loading: false, refetch: q.refetch };
  }
  if (!live) return { goals: SAMPLE_GOALS, sample: true, loading: false, refetch: q.refetch };
  return { goals: q.data ?? [], sample: false, loading: q.isLoading, refetch: q.refetch };
}

export function useActivity(vault: string) {
  return useQuery({
    queryKey: ['activity', vault],
    enabled: !!supabase && vault.startsWith('0x'),
    queryFn: async () => {
      const { data } = await supabase!.from('activity').select('*').eq('vault', vault.toLowerCase()).order('created_at', { ascending: false }).limit(20);
      return (data ?? []).map((a: Record<string, string>) => ({
        at: new Date(a.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
        title: a.title, detail: a.detail, amount: a.amount ?? '', tone: a.tone ?? 'bloom',
      }));
    },
  });
}
