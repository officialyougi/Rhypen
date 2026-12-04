// The robot. Runs every 15 minutes in US market hours (GitHub Actions cron).
// For every goal vault: read it, ask the engine what to do, do it inside the
// vault's onchain limits, and write each move with its reason to Supabase so
// the app can show "what Rhypen did, and why".

import { createPublicClient, createWalletClient, http, formatUnits, parseUnits, type Address, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { base } from 'viem/chains';
import { createClient } from '@supabase/supabase-js';
import { plan, marketStatus, DEFAULT_BASKET, type GoalState, type Action } from '../../engine/src/index.ts';

const env = (k: string, required = true) => {
  const v = process.env[k]?.trim();
  if (!v && required) throw new Error(`Missing ${k}`);
  return v ?? '';
};

const DRY = process.env.DRY_RUN === '1' || !process.env.OPERATOR_PRIVATE_KEY;
const FACTORY = env('FACTORY_ADDRESS') as Address;
const FROM_BLOCK = BigInt(env('FACTORY_BLOCK', false) || '0');
const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' as Address;
const PROFILES = ['careful', 'balanced', 'bold'] as const;

const pub = createPublicClient({ chain: base, transport: http(env('BASE_RPC_URL')) });
const operator = DRY ? null : privateKeyToAccount(env('OPERATOR_PRIVATE_KEY') as Hex);
const wallet = operator ? createWalletClient({ account: operator, chain: base, transport: http(env('BASE_RPC_URL')) }) : null;
const db = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY')) : null;

const factoryAbi = [
  { type: 'event', name: 'GoalCreated', inputs: [
    { name: 'owner', type: 'address', indexed: true }, { name: 'vault', type: 'address', indexed: true },
    { name: 'target', type: 'uint256', indexed: false }, { name: 'dueDate', type: 'uint64', indexed: false },
    { name: 'profile', type: 'uint8', indexed: false }, { name: 'name', type: 'string', indexed: false }] },
] as const;

const v = (name: string, inputs: string[] = [], outputs: string[] = []) => ({
  type: 'function', name, stateMutability: outputs.length ? 'view' : 'nonpayable',
  inputs: inputs.map((t, i) => ({ name: `a${i}`, type: t })), outputs: outputs.map((t) => ({ type: t })),
}) as const;

const vaultAbi = [
  v('target', [], ['uint256']), v('dueDate', [], ['uint64']), v('profile', [], ['uint8']), v('paid', [], ['bool']),
  v('operatorEnabled', [], ['bool']), v('assetList', [], ['address[]']), v('connector', [], ['address']),
  v('debt', [], ['uint256']), v('price', ['address'], ['uint256']),
  v('buy', ['address', 'uint256', 'uint256']), v('sell', ['address', 'uint256', 'uint256']),
  v('borrow', ['address[]', 'uint256[]', 'uint256']), v('repay', ['uint256']),
  v('deleverage', ['address', 'uint256', 'uint256']), v('payout'),
  { type: 'event', name: 'Bought', inputs: [{ name: 'asset', type: 'address', indexed: true }, { name: 'usdcIn', type: 'uint256', indexed: false }, { name: 'amountOut', type: 'uint256', indexed: false }] },
  { type: 'event', name: 'Sold', inputs: [{ name: 'asset', type: 'address', indexed: true }, { name: 'amountIn', type: 'uint256', indexed: false }, { name: 'usdcOut', type: 'uint256', indexed: false }] },
] as const;
const erc20 = [v('balanceOf', ['address'], ['uint256']), v('symbol', [], ['string']), v('decimals', [], ['uint8'])] as const;
const connectorAbi = [v('collateralOf', ['address', 'address'], ['uint256'])] as const;

type Meta = { symbol: string; decimals: number };
const metaCache = new Map<Address, Meta>();
async function meta(a: Address): Promise<Meta> {
  if (!metaCache.has(a)) {
    const [symbol, decimals] = await Promise.all([
      pub.readContract({ address: a, abi: erc20, functionName: 'symbol' }) as Promise<string>,
      pub.readContract({ address: a, abi: erc20, functionName: 'decimals' }) as Promise<number>,
    ]);
    metaCache.set(a, { symbol, decimals: Number(decimals) });
  }
  return metaCache.get(a)!;
}

async function log(vault: Address, title: string, detail: string, amount = '', tone = 'bloom', tx?: string) {
  console.log(`[${vault.slice(0, 8)}] ${title} ${amount} - ${detail}${tx ? ` (${tx})` : ''}`);
  if (db) await db.from('activity').insert({ vault: vault.toLowerCase(), title, detail, amount, tone, tx_hash: tx ?? null });
}

async function send(vault: Address, functionName: string, args: unknown[]): Promise<string | undefined> {
  if (DRY || !wallet) return undefined;
  const { request } = await pub.simulateContract({ account: operator!, address: vault, abi: vaultAbi, functionName: functionName as never, args: args as never });
  const hash = await wallet.writeContract(request as never);
  const rcpt = await pub.waitForTransactionReceipt({ hash });
  if (rcpt.status !== 'success') throw new Error(`${functionName} reverted`);
  return hash;
}

async function costBasis(vault: Address, bySymbol: Map<string, Address>) {
  const [buys, sells] = await Promise.all([
    pub.getContractEvents({ address: vault, abi: vaultAbi, eventName: 'Bought', fromBlock: FROM_BLOCK }),
    pub.getContractEvents({ address: vault, abi: vaultAbi, eventName: 'Sold', fromBlock: FROM_BLOCK }),
  ]);
  const lots = new Map<Address, { units: number; cost: number }>();
  const events = [...buys.map((e) => ({ ...e, kind: 'buy' })), ...sells.map((e) => ({ ...e, kind: 'sell' }))]
    .sort((a, b) => Number(a.blockNumber - b.blockNumber) || a.logIndex - b.logIndex);
  for (const e of events) {
    const args = e.args as Record<string, bigint | Address>;
    const asset = args.asset as Address;
    const m = await meta(asset);
    const lot = lots.get(asset) ?? { units: 0, cost: 0 };
    if (e.kind === 'buy') { lot.units += Number(formatUnits(args.amountOut as bigint, m.decimals)); lot.cost += Number(formatUnits(args.usdcIn as bigint, 6)); }
    else { const u = Number(formatUnits(args.amountIn as bigint, m.decimals)); const avg = lot.units ? lot.cost / lot.units : 0; lot.units -= u; lot.cost -= avg * u; }
    lots.set(asset, lot);
  }
  const out: Record<string, number> = {};
  for (const [sym, a] of bySymbol) { const l = lots.get(a); if (l && l.units > 0) out[sym] = l.cost / l.units; }
  return out;
}

async function handle(vault: Address, now: number, tradable: boolean) {
  const r = (fn: string, args: unknown[] = []) => pub.readContract({ address: vault, abi: vaultAbi, functionName: fn as never, args: args as never });
  const [target, due, profile, paid, robotOn, assets, connector, debt] = await Promise.all([
    r('target'), r('dueDate'), r('profile'), r('paid'), r('operatorEnabled'), r('assetList'), r('connector'), r('debt'),
  ]) as [bigint, bigint, number, boolean, boolean, Address[], Address, bigint];
  if (!robotOn) return;
  const bySymbol = new Map<string, Address>();
  const holdings: Record<string, number> = {}, collateral: Record<string, number> = {}, prices: Record<string, number> = {};
  for (const a of assets) {
    const m = await meta(a);
    bySymbol.set(m.symbol, a);
    const [bal, posted, px] = await Promise.all([
      pub.readContract({ address: a, abi: erc20, functionName: 'balanceOf', args: [vault] }) as Promise<bigint>,
      pub.readContract({ address: connector, abi: connectorAbi, functionName: 'collateralOf', args: [vault, a] }) as Promise<bigint>,
      (r('price', [a]) as Promise<bigint>).catch(() => 0n),
    ]);
    holdings[m.symbol] = Number(formatUnits(bal, m.decimals));
    collateral[m.symbol] = Number(formatUnits(posted, m.decimals));
    prices[m.symbol] = Number(formatUnits(px, 8));
  }
  const stale = Object.values(prices).some((p) => p <= 0);
  const usdc = Number(formatUnits(await pub.readContract({ address: USDC, abi: erc20, functionName: 'balanceOf', args: [vault] }) as bigint, 6));
  const state: GoalState = {
    profile: PROFILES[Number(profile)] ?? 'balanced', target: Number(formatUnits(target, 6)), dueAt: Number(due) * 1000,
    usdc, holdings, collateral, debt: Number(formatUnits(debt, 6)), cost: await costBasis(vault, bySymbol), paid,
  };
  const basket = Object.fromEntries(Object.entries(DEFAULT_BASKET).filter(([t]) => bySymbol.has(t)));
  const totalW = Object.values(basket).reduce((a, b) => a + b, 0) || 1;
  for (const k of Object.keys(basket)) basket[k] /= totalW;
  const p = plan(state, { now, prices, tradable: tradable && !stale }, basket);
  let skipRepay = false;
  for (const a of p.actions) {
    // One stock's pool drifting more than 1.5% from Chainlink makes the vault refuse
    // that trade; skip it this round and still do the rest.
    try { await act(vault, a, p.why, bySymbol, prices, () => { skipRepay = true; }, () => skipRepay); }
    catch (err) { console.error(`[${vault.slice(0, 8)}] ${a.type} skipped:`, (err as Error).message.split('\n')[0]); }
  }
}

const connectorCache = new Map<Address, Address>();
async function connectorOf(vault: Address): Promise<Address> {
  if (!connectorCache.has(vault)) connectorCache.set(vault, await pub.readContract({ address: vault, abi: vaultAbi, functionName: 'connector' as never }) as Address);
  return connectorCache.get(vault)!;
}

async function act(vault: Address, a: Action, why: string, bySymbol: Map<string, Address>, prices: Record<string, number>, markDelever: () => void, delevered: () => boolean) {
  const SLIP = 0.99; // ask for at most 1% worse than the oracle; the vault enforces 1.5%
  if (a.type === 'notify') return log(vault, 'Heads up', a.message, '', 'coral');
  if (a.type === 'buy') {
    const asset = bySymbol.get(a.ticker)!; const m = await meta(asset);
    const minOut = parseUnits(((a.usd / prices[a.ticker]) * SLIP).toFixed(m.decimals > 8 ? 8 : m.decimals), m.decimals);
    const tx = await send(vault, 'buy', [asset, parseUnits(a.usd.toFixed(6), 6), minOut]);
    return log(vault, `Bought ${a.ticker.replace(/c$/, '')}`, why, `$${a.usd.toFixed(2)}`, 'sprout', tx);
  }
  if (a.type === 'sell') {
    const asset = bySymbol.get(a.ticker)!; const m = await meta(asset);
    let amount = parseUnits(a.units.toFixed(Math.min(8, m.decimals)), m.decimals);
    // Float rounding can ask for a hair more than exists; never exceed what's really there.
    const have = a.fromCollateral
      ? await pub.readContract({ address: await connectorOf(vault), abi: connectorAbi, functionName: 'collateralOf', args: [vault, asset] }) as bigint
      : await pub.readContract({ address: asset, abi: erc20, functionName: 'balanceOf', args: [vault] }) as bigint;
    if (amount > have) amount = have;
    const minUsdc = parseUnits((a.usd * SLIP).toFixed(6), 6);
    const tx = await send(vault, a.fromCollateral ? 'deleverage' : 'sell', [asset, amount, minUsdc]);
    if (a.fromCollateral) markDelever();
    return log(vault, `Moved $${a.usd.toFixed(2)} into dollars`, why, `$${a.usd.toFixed(2)}`, 'mango', tx);
  }
  if (a.type === 'borrow') {
    const assets: Address[] = [], amounts: bigint[] = [];
    for (const [t, u] of Object.entries(a.collateral)) {
      if (u <= 0) continue; const asset = bySymbol.get(t)!; const m = await meta(asset);
      const want = parseUnits(u.toFixed(Math.min(8, m.decimals)), m.decimals);
      const have = await pub.readContract({ address: asset, abi: erc20, functionName: 'balanceOf', args: [vault] }) as bigint;
      assets.push(asset); amounts.push(want > have ? have : want);
    }
    const tx = await send(vault, 'borrow', [assets, amounts, parseUnits(a.usd.toFixed(6), 6)]);
    return log(vault, 'Safety net caught a dip', why, `$${a.usd.toFixed(2)}`, 'bloom', tx);
  }
  if (a.type === 'repay') {
    if (delevered()) return; // deleverage already repaid
    const tx = await send(vault, 'repay', [parseUnits(a.usd.toFixed(6), 6)]);
    return log(vault, 'Repaid safety-net loan', why, `$${a.usd.toFixed(2)}`, 'sprout', tx);
  }
  if (a.type === 'payout') {
    const tx = await send(vault, 'payout', []);
    return log(vault, 'Paid in full', why, `$${a.usd.toFixed(2)}`, 'mango', tx);
  }
}

async function main() {
  const now = Date.now();
  const m = marketStatus(now);
  console.log(`Rhypen keeper ${DRY ? '(dry run)' : ''} · market: ${m.reason}`);
  const created = await pub.getContractEvents({ address: FACTORY, abi: factoryAbi, eventName: 'GoalCreated', fromBlock: FROM_BLOCK });
  if (db && created.length) {
    await db.from('goals').upsert(created.map((e) => ({
      vault: String(e.args.vault).toLowerCase(), owner: String(e.args.owner).toLowerCase(), name: e.args.name,
      target: Number(formatUnits(e.args.target as bigint, 6)), due_at: new Date(Number(e.args.dueDate) * 1000).toISOString(),
      profile: Number(e.args.profile), created_block: Number(e.blockNumber),
    })), { onConflict: 'vault' });
  }
  let failures = 0;
  for (const e of created) {
    const vault = e.args.vault as Address;
    try { await handle(vault, now, m.tradable); }
    catch (err) { failures++; console.error(`[${vault}]`, (err as Error).message); }
  }
  if (db) await db.from('keeper_runs').insert({ market: m.reason, goals: created.length, failures, dry_run: DRY });
  console.log(`Checked ${created.length} goal(s), ${failures} failure(s).`);
}

main().catch((e) => { console.error(e); process.exit(1); });
