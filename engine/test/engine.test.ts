import { test } from 'node:test';
import assert from 'node:assert/strict';
import { targetStockShare, stageFor, DAY_MS } from '../src/schedule.ts';
import { marketStatus } from '../src/market.ts';
import { plan, RULES, type GoalState } from '../src/planner.ts';
import { simulate, simulateNaive } from '../src/simulate.ts';
import { runTimeMachine } from '../src/timemachine.ts';

const T = ['AAPLc', 'MSFTc', 'GOOGLc', 'AMZNc', 'NVDAc'];
const flat = (p: number) => Object.fromEntries(T.map((t) => [t, p]));
const base = (o: Partial<GoalState> = {}): GoalState => ({
  profile: 'balanced', target: 2400, dueAt: Date.UTC(2027, 8, 1), usdc: 0,
  holdings: {}, collateral: {}, debt: 0, cost: {}, paid: false, ...o,
});
const TUE_11AM_NY = Date.UTC(2026, 11, 8, 16, 0); // Tue 8 Dec 2026, 11:00 New York

test('glide path only ever moves toward safety as the date nears', () => {
  for (const p of ['careful', 'balanced', 'bold'] as const) {
    let prev = Infinity;
    for (let m = 24; m >= 0; m -= 0.25) {
      const s = targetStockShare(p, m);
      assert.ok(s <= prev + 1e-9, `${p} at ${m} months`);
      assert.ok(s >= 0 && s <= 0.8);
      prev = s;
    }
    assert.equal(targetStockShare(p, 0), 0);
  }
  assert.equal(targetStockShare('balanced', 12), 0.7);
  assert.equal(stageFor(0), 'ready');
  assert.equal(stageFor(18), 'seed');
});

test('market hours: weekends, holidays and session edges are not tradable', () => {
  assert.equal(marketStatus(TUE_11AM_NY).tradable, true);
  assert.equal(marketStatus(Date.UTC(2026, 11, 12, 16, 0)).open, false); // Saturday
  assert.equal(marketStatus(Date.UTC(2026, 11, 25, 16, 0)).reason, 'holiday'); // Christmas
  const s = marketStatus(Date.UTC(2026, 11, 8, 14, 35)); // 9:35 New York
  assert.equal(s.open, true);
  assert.equal(s.tradable, false);
});

test('growing phase puts new money to work across the basket', () => {
  const p = plan(base({ usdc: 500 }), { now: TUE_11AM_NY, prices: flat(100), tradable: true });
  assert.equal(p.phase, 'growing');
  const buys = p.actions.filter((a) => a.type === 'buy');
  assert.equal(buys.length, 5);
  const total = buys.reduce((a, b) => a + (b.type === 'buy' ? b.usd : 0), 0);
  assert.ok(total > 250 && total <= 500, `bought ${total}`); // ~9 months out: about 60% in stocks
});

test('nothing trades while the market is closed', () => {
  const p = plan(base({ usdc: 500 }), { now: TUE_11AM_NY, prices: flat(100), tradable: false });
  assert.equal(p.actions.length, 0);
});

test('reaching the target early locks everything into dollars', () => {
  const p = plan(base({ usdc: 1000, holdings: { AAPLc: 15 }, cost: { AAPLc: 80 } }), { now: TUE_11AM_NY, prices: { AAPLc: 100 }, tradable: true });
  assert.equal(p.phase, 'locked');
  assert.deepEqual(p.actions.map((a) => a.type), ['sell']);
});

test('down market in the final stretch: hold shares, then borrow a capped amount', () => {
  const due = Date.UTC(2027, 8, 1, 16);
  const s = base({ dueAt: due, usdc: 1500, holdings: { AAPLc: 10 }, cost: { AAPLc: 100 } }); // worth $2,300 after a 20% drop
  const early = plan(s, { now: due - 10 * DAY_MS, prices: { AAPLc: 80 }, tradable: true });
  assert.deepEqual(early.actions.map((a) => a.type), ['notify']); // holds shares, nudges the saver
  assert.match(early.why, /down 20%/);
  const settle = plan(s, { now: due - 1 * DAY_MS, prices: { AAPLc: 80 }, tradable: true });
  const borrow = settle.actions.find((a) => a.type === 'borrow');
  assert.ok(borrow && borrow.type === 'borrow');
  assert.ok(borrow.usd <= RULES.maxBorrowShare * 800 + 1e-9, 'loan never exceeds 30% of stock value');
});

test('payday pays the target in full', () => {
  const due = Date.UTC(2027, 8, 1, 16);
  const p = plan(base({ dueAt: due, usdc: 2400 }), { now: due + 1000, prices: {}, tradable: false });
  assert.deepEqual(p.actions, [{ type: 'payout', usd: 2400 }]);
});

test('real history: the 2020 crash pays rent in full, a plain app does not', () => {
  const r = runTimeMachine({ scenario: 'covid', target: 2400, weekly: 45, profile: 'balanced' });
  assert.equal(r.rhypen.paidOnTime, true);
  assert.ok(r.plain.paidOut < 2300);
});

test('time machine: a crash weeks before rent still pays in full; a plain app falls short', () => {
  const start = Date.UTC(2026, 8, 1, 16);
  const due = Date.UTC(2027, 8, 1, 16);
  const crashFrom = 330; // ~5 weeks before due
  const priceOn = (d: number) => {
    const wd = new Date(start + d * DAY_MS).getUTCDay();
    if (wd === 0 || wd === 6) return null;
    let p = 100 * (1 + 0.0004 * d); // gentle climb
    if (d >= crashFrom) p *= Math.max(0.72, 1 - 0.012 * (d - crashFrom)); // -28%
    if (d > 400) p *= 1 + 0.004 * (d - 400); // recovery after payday
    return flat(p);
  };
  const inp = { profile: 'balanced' as const, target: 2400, start, due, deposit: { amount: 50, everyDays: 7 }, priceOn };
  const r = simulate(inp);
  assert.equal(r.paidOnTime, true, 'rent paid in full on time');
  const naive = simulateNaive(inp);
  assert.ok(naive.paidOut < 2400, `plain app paid ${naive.paidOut.toFixed(2)}`);
});
