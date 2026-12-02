// The time machine. Runs a goal day by day through a price path using the real
// planner, so the demo shows exactly what Rhypen would have done.

import { DAY_MS } from './schedule.ts';
import { plan, snapshot, DEFAULT_BASKET, RULES, type Basket, type GoalState, type Phase, type Rules, type Ticker } from './planner.ts';

export interface SimInput {
  profile: GoalState['profile'];
  target: number;
  start: number;               // ms
  due: number;                 // ms
  deposit: { amount: number; everyDays: number; first?: number };
  /** Price of each ticker on day i (i = days since start). Return null on market holidays/weekends. */
  priceOn: (day: number) => Record<Ticker, number> | null;
  basket?: Basket;
  rules?: Rules;
  feeRate?: number;            // swap cost, e.g. 0.002
  borrowApr?: number;          // e.g. 0.08
}

export interface SimDay {
  day: number; t: number; usdc: number; stocks: number; debt: number; value: number;
  phase: Phase; why: string; acted: boolean;
}

export interface SimResult {
  days: SimDay[];
  paidOut: number;
  paidOnTime: boolean;
  borrowedTotal: number;
  soldUsd: number;
  finalDebt: number;
}

export function simulate(inp: SimInput): SimResult {
  const basket = inp.basket ?? DEFAULT_BASKET;
  const rules = inp.rules ?? RULES;
  const fee = inp.feeRate ?? 0.002;
  const apr = inp.borrowApr ?? 0.08;
  const s: GoalState = {
    profile: inp.profile, target: inp.target, dueAt: inp.due, usdc: 0,
    holdings: {}, collateral: {}, debt: 0, cost: {}, paid: false,
  };
  const days: SimDay[] = [];
  let lastPrices: Record<Ticker, number> = {};
  let paidOut = 0, paidOnTime = false, borrowedTotal = 0, soldUsd = 0;
  const totalDays = Math.ceil((inp.due - inp.start) / DAY_MS) + 120; // run past due to show repayment

  for (let d = 0; d <= totalDays; d++) {
    const t = inp.start + d * DAY_MS;
    if (s.debt > 0) s.debt *= 1 + apr / 365;
    const first = inp.deposit.first ?? 0;
    if (d >= first && (d - first) % inp.deposit.everyDays === 0 && t < inp.due) s.usdc += inp.deposit.amount;
    else if (s.paid && s.debt > 0 && (d - first) % inp.deposit.everyDays === 0) s.usdc += inp.deposit.amount; // keeps saving to repay

    const todays = inp.priceOn(d);
    if (todays) lastPrices = todays;
    if (!Object.keys(lastPrices).length) continue;
    const m = { now: t, prices: lastPrices, tradable: !!todays };
    const p = plan(s, m, basket, rules);

    for (const a of p.actions) {
      if (a.type === 'buy') {
        const usd = Math.min(a.usd, s.usdc);
        const units = (usd * (1 - fee)) / m.prices[a.ticker];
        const prev = s.holdings[a.ticker] ?? 0;
        s.cost[a.ticker] = ((s.cost[a.ticker] ?? 0) * prev + usd) / (prev + units);
        s.holdings[a.ticker] = prev + units;
        s.usdc -= usd;
      } else if (a.type === 'sell') {
        const book = a.fromCollateral ? s.collateral : s.holdings;
        const units = Math.min(a.units, book[a.ticker] ?? 0);
        book[a.ticker] = (book[a.ticker] ?? 0) - units;
        const got = units * m.prices[a.ticker] * (1 - fee);
        s.usdc += got; soldUsd += got;
      } else if (a.type === 'borrow') {
        for (const [tk, u] of Object.entries(a.collateral)) {
          s.collateral[tk] = (s.collateral[tk] ?? 0) + u;
          s.holdings[tk] = (s.holdings[tk] ?? 0) - u;
        }
        s.debt += a.usd; s.usdc += a.usd; borrowedTotal += a.usd;
      } else if (a.type === 'repay') {
        const usd = Math.min(a.usd, s.usdc, s.debt);
        s.debt -= usd; s.usdc -= usd;
        if (s.debt < 0.01) { // loan closed: collateral comes back
          for (const [tk, u] of Object.entries(s.collateral)) s.holdings[tk] = (s.holdings[tk] ?? 0) + u;
          s.collateral = {}; s.debt = 0;
        }
      } else if (a.type === 'payout') {
        const usd = Math.min(a.usd, s.usdc);
        s.usdc -= usd; paidOut = usd; s.paid = true;
        paidOnTime = usd >= s.target - 0.01 && t <= inp.due + 3 * DAY_MS;
      }
    }
    const snap = snapshot(s, m);
    days.push({ day: d, t, usdc: s.usdc, stocks: snap.stocks, debt: s.debt, value: snap.value, phase: p.phase, why: p.why, acted: p.actions.length > 0 });
    if (s.paid && s.debt <= 0.01 && t > inp.due) break;
  }
  return { days, paidOut, paidOnTime, borrowedTotal, soldUsd, finalDebt: s.debt };
}

/** What a plain "buy stocks and sell on the day" app would have done. */
export function simulateNaive(inp: SimInput): { paidOut: number; soldAtLossUsd: number } {
  let units = 0, cost = 0, cash = 0;
  const totalDays = Math.ceil((inp.due - inp.start) / DAY_MS);
  let last: Record<Ticker, number> = {};
  const basket = inp.basket ?? DEFAULT_BASKET;
  const idx = (p: Record<Ticker, number>) => Object.entries(basket).reduce((a, [t, w]) => a + w * p[t], 0);
  for (let d = 0; d <= totalDays; d++) {
    const first = inp.deposit.first ?? 0;
    if (d >= first && (d - first) % inp.deposit.everyDays === 0) cash += inp.deposit.amount;
    const p = inp.priceOn(d); if (p) last = p;
    if (p && cash > 0) { units += (cash * (1 - (inp.feeRate ?? 0.002))) / idx(p); cost += cash; cash = 0; }
  }
  const value = units * idx(last) * (1 - (inp.feeRate ?? 0.002)) + cash;
  return { paidOut: Math.min(value, inp.target), soldAtLossUsd: Math.max(0, cost - value) };
}
