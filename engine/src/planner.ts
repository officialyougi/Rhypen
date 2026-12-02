// The brain. Given one goal's current state and today's prices, decide what
// (if anything) the vault should do. Pure function: no network, no chain, so
// the same rules drive the live keeper, the tests and the time-machine demo.

import { DAY_MS, monthsLeft, targetStockShare, type Profile } from './schedule.ts';

export type Ticker = string;

export interface Basket { [ticker: Ticker]: number } // weights, sum to 1

export const DEFAULT_BASKET: Basket = { AAPLc: 0.25, MSFTc: 0.25, GOOGLc: 0.2, AMZNc: 0.2, NVDAc: 0.1 };

export interface GoalState {
  profile: Profile;
  target: number;          // USD the goal must pay out
  dueAt: number;           // ms
  usdc: number;            // dollars sitting in the vault
  holdings: Record<Ticker, number>;   // stock units held freely
  collateral: Record<Ticker, number>; // stock units posted to the lender
  debt: number;            // USD owed to the lender
  cost: Record<Ticker, number>;       // average cost per unit, for dip detection
  paid: boolean;
}

export interface MarketView {
  now: number;
  prices: Record<Ticker, number>;
  tradable: boolean;       // US session open, inside our window, feeds fresh
}

export interface Rules {
  minTradeUsd: number;      // ignore tiny trades
  driftBand: number;        // only rebalance if off target by this share of value
  maxDailySellShare: number;// spread selling: at most this share of value per day
  lockInAt: number;         // value >= target * this => lock everything in dollars
  borrowWindowDays: number; // safety net only in the final stretch
  settleDaysEarly: number;  // aim to have the money ready this many days early
  maxBorrowShare: number;   // loan never above this share of stock value
  deleverAt: number;        // if loan climbs above this share, sell to protect it
  dipThreshold: number;     // stocks this far below cost count as "down"
}

export const RULES: Rules = {
  minTradeUsd: 10,
  driftBand: 0.05,
  maxDailySellShare: 0.1,
  lockInAt: 1.0,
  borrowWindowDays: 21,
  settleDaysEarly: 2,
  maxBorrowShare: 0.3,
  deleverAt: 0.45,
  dipThreshold: 0.05,
};

export type Action =
  | { type: 'buy'; ticker: Ticker; usd: number }
  | { type: 'sell'; ticker: Ticker; units: number; usd: number; fromCollateral?: boolean }
  | { type: 'borrow'; usd: number; collateral: Record<Ticker, number> }
  | { type: 'repay'; usd: number }
  | { type: 'payout'; usd: number }
  | { type: 'notify'; message: string };

export interface Plan { actions: Action[]; why: string; phase: Phase }
export type Phase = 'growing' | 'locked' | 'final-stretch' | 'payday' | 'repaying' | 'done';

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const valueOf = (units: Record<Ticker, number>, p: Record<Ticker, number>) =>
  sum(Object.entries(units).map(([t, u]) => u * (p[t] ?? 0)));
const round2 = (x: number) => Math.round(x * 100) / 100;

export function snapshot(s: GoalState, m: MarketView) {
  const free = valueOf(s.holdings, m.prices);
  const posted = valueOf(s.collateral, m.prices);
  const stocks = free + posted;
  const costValue = sum(Object.entries({ ...merge(s.holdings, s.collateral) }).map(([t, u]) => u * (s.cost[t] ?? m.prices[t] ?? 0)));
  const drawdown = costValue > 0 ? stocks / costValue - 1 : 0;
  const value = s.usdc + stocks - s.debt;
  return { free, posted, stocks, value, drawdown, ready: Math.min(1, s.usdc / s.target) };
}

function merge(a: Record<Ticker, number>, b: Record<Ticker, number>) {
  const out: Record<Ticker, number> = { ...a };
  for (const [t, u] of Object.entries(b)) out[t] = (out[t] ?? 0) + u;
  return out;
}

/** Sell `usd` worth of freely held stock, proportionally to what is held. */
function sellAcross(s: GoalState, m: MarketView, usd: number): Action[] {
  const free = valueOf(s.holdings, m.prices);
  if (free <= 0 || usd <= 0) return [];
  const share = Math.min(1, usd / free);
  return Object.entries(s.holdings)
    .filter(([, u]) => u > 0)
    .map(([t, u]) => {
      const units = share >= 0.999 ? u : u * share;
      return { type: 'sell' as const, ticker: t, units, usd: round2(units * m.prices[t]) };
    })
    .filter((a) => a.usd >= 1);
}

function buyAcross(basket: Basket, usd: number): Action[] {
  return Object.entries(basket)
    .map(([t, w]) => ({ type: 'buy' as const, ticker: t, usd: round2(usd * w) }))
    .filter((a) => a.usd >= 1);
}

export function plan(s: GoalState, m: MarketView, basket: Basket = DEFAULT_BASKET, r: Rules = RULES): Plan {
  const snap = snapshot(s, m);
  const daysLeft = (s.dueAt - m.now) / DAY_MS;

  // 1. After payday: pay the safety-net loan back, then we're done.
  if (s.paid) {
    if (s.debt <= 0.01) return { actions: [], why: 'Goal paid. Nothing owed.', phase: 'done' };
    const acts: Action[] = [];
    if (s.usdc > 0) acts.push({ type: 'repay', usd: round2(Math.min(s.usdc, s.debt)) });
    const left = s.debt - Math.min(s.usdc, s.debt);
    if (left > 0.01 && m.tradable && (snap.drawdown >= 0 || s.debt > r.deleverAt * snap.posted)) {
      acts.push(...sellCollateral(s, m, left));
      acts.push({ type: 'repay', usd: round2(left) });
    }
    return { actions: acts, why: snap.drawdown >= 0 ? 'Stocks have recovered: repaying the safety-net loan.' : 'Repaying the safety-net loan from new deposits while stocks recover.', phase: 'repaying' };
  }

  // 2. Payday.
  if (daysLeft <= 0) {
    if (s.usdc >= s.target - 0.01) return { actions: [{ type: 'payout', usd: s.target }], why: 'Due date reached. Paying out in full.', phase: 'payday' };
    const net = safetyNet(s, m, snap, r, s.target - s.usdc);
    return { actions: [...net.actions, { type: 'payout', usd: round2(Math.min(s.target, s.usdc + net.raised)) }], why: net.why, phase: 'payday' };
  }

  // 3. Protect any open loan first.
  if (s.debt > 0 && snap.posted > 0 && s.debt > r.deleverAt * snap.posted && m.tradable) {
    const targetDebt = r.maxBorrowShare * snap.posted * 0.9;
    const cut = s.debt - targetDebt;
    return { actions: [...sellCollateral(s, m, cut), { type: 'repay', usd: round2(cut) }], why: 'Stocks fell further: trimming the loan back to a safe size.', phase: 'final-stretch' };
  }

  // 4. Already enough? Lock it in. Don't gamble money you've already earned.
  if (snap.value >= s.target * r.lockInAt) {
    if (snap.free < r.minTradeUsd) return { actions: [], why: 'Goal reached and safe in dollars.', phase: 'locked' };
    if (!m.tradable) return { actions: [], why: 'Goal reached. Locking in when the US market opens.', phase: 'locked' };
    return { actions: sellAcross(s, m, snap.free), why: 'You have reached your target early. Locking it all into dollars.', phase: 'locked' };
  }

  // 5. Final stretch: make sure the full amount is in dollars a couple of days early.
  if (daysLeft <= r.borrowWindowDays) {
    const settled = daysLeft <= r.settleDaysEarly;
    const shortfall = s.target - s.usdc;
    if (shortfall <= 0.01) return { actions: [], why: 'Ready. The full amount is safe in dollars.', phase: 'final-stretch' };
    if (snap.stocks <= 0) return { actions: [{ type: 'notify', message: `Add $${round2(shortfall)} to reach your goal on time.` }], why: 'Short of target with nothing left in stocks.', phase: 'final-stretch' };
    // Down market: hold shares, plan to borrow on settle day. Up market: sell gradually.
    const down = snap.drawdown <= -r.dipThreshold;
    const gap = s.target - snap.value;
    const nudge: Action[] = gap >= 1 ? [{ type: 'notify', message: `You're $${Math.ceil(gap)} short of $${s.target}. Add it before the due date to be paid in full.` }] : [];
    if (down && !settled) return { actions: nudge, why: `Market is down ${Math.round(-snap.drawdown * 100)}%. Holding shares; the safety net will cover the gap if needed.`, phase: 'final-stretch' };
    if (down && settled) {
      const net = safetyNet(s, m, snap, r, shortfall);
      return { actions: [...nudge, ...net.actions], why: net.why, phase: 'final-stretch' };
    }
    if (!m.tradable) return { actions: nudge, why: 'Waiting for the US market to open to move the last part into dollars.', phase: 'final-stretch' };
    const perDay = settled ? shortfall : Math.max(shortfall / Math.max(1, daysLeft - r.settleDaysEarly), r.minTradeUsd);
    return { actions: [...nudge, ...sellAcross(s, m, Math.min(shortfall, perDay))], why: 'Final stretch: moving the rest into dollars a little each day.', phase: 'final-stretch' };
  }

  // 6. Growing: follow the glide path.
  const share = targetStockShare(s.profile, monthsLeft(m.now, s.dueAt));
  const wantStocks = share * snap.value;
  const diff = wantStocks - snap.free;
  const band = Math.max(r.minTradeUsd, r.driftBand * snap.value);
  if (Math.abs(diff) < band) return { actions: [], why: `On plan: ${Math.round(share * 100)}% in stocks.`, phase: 'growing' };
  if (!m.tradable) return { actions: [], why: 'Rebalance waiting for US market hours.', phase: 'growing' };
  if (diff > 0) {
    const usd = Math.min(diff, s.usdc);
    if (usd < r.minTradeUsd) return { actions: [], why: 'On plan.', phase: 'growing' };
    return { actions: buyAcross(basket, usd), why: `Putting new money to work: target is ${Math.round(share * 100)}% in stocks.`, phase: 'growing' };
  }
  const usd = Math.min(-diff, r.maxDailySellShare * snap.value);
  return { actions: sellAcross(s, m, usd), why: `Date is getting closer: moving toward ${Math.round(share * 100)}% stocks, a step at a time.`, phase: 'growing' };
}

function sellCollateral(s: GoalState, m: MarketView, usd: number): Action[] {
  const posted = valueOf(s.collateral, m.prices);
  if (posted <= 0 || usd <= 0) return [];
  const share = Math.min(1, usd / posted);
  return Object.entries(s.collateral).filter(([, u]) => u > 0).map(([t, u]) => {
    const units = u * share;
    return { type: 'sell' as const, ticker: t, units, usd: round2(units * m.prices[t]), fromCollateral: true };
  });
}

/** Cover a shortfall without selling low: borrow up to the cap, sell only the rest. */
function safetyNet(s: GoalState, m: MarketView, snap: ReturnType<typeof snapshot>, r: Rules, shortfall: number) {
  const cap = Math.max(0, r.maxBorrowShare * snap.stocks - s.debt);
  const borrow = round2(Math.min(shortfall, cap));
  const actions: Action[] = [];
  if (borrow >= 1) actions.push({ type: 'borrow', usd: borrow, collateral: { ...s.holdings } });
  let raised = borrow;
  const rest = shortfall - borrow;
  if (rest > 0.01 && m.tradable) {
    // Whatever the loan can't safely cover, we sell. Selling some is better than missing rent.
    const sells = sellCollateralOrFree(s, m, rest);
    actions.push(...sells);
    raised += sum(sells.map((a) => (a.type === 'sell' ? a.usd : 0)));
  }
  const why = borrow >= 1
    ? `Market is down ${Math.round(-snap.drawdown * 100)}%. Safety net borrowed $${borrow} so your shares were not sold low.`
    : 'Covering the last part of the goal.';
  return { actions, raised, why };
}

function sellCollateralOrFree(s: GoalState, m: MarketView, usd: number): Action[] {
  // After a borrow, free holdings become collateral; sell from collateral then.
  return sellCollateral({ ...s, collateral: merge(s.holdings, s.collateral) }, m, usd);
}
