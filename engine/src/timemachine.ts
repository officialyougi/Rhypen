// Replays real market history for the demo. Coinbase stock tokens only exist
// since August 2026, so the S&P 500 stands in for the Rhypen basket.

import data from '../data/sp500-monthly.json' with { type: 'json' };
import { DAY_MS, type Profile } from './schedule.ts';
import { simulate, type SimResult } from './simulate.ts';

export interface Scenario { id: string; title: string; blurb: string; start: string; due: string }

export const SCENARIOS: Scenario[] = [
  { id: 'covid', title: 'The sudden crash', blurb: 'Rent due 1 April 2020. Markets fell about a fifth in March.', start: '2019-04', due: '2020-04' },
  { id: 'slide', title: 'The long slide', blurb: 'School fees due 1 October 2022, after a year of falling prices.', start: '2021-10', due: '2022-10' },
  { id: 'crisis', title: 'The big one', blurb: 'A wedding on 1 November 2008, in the middle of the financial crisis.', start: '2007-05', due: '2008-11' },
  { id: 'calm', title: 'A good year', blurb: 'A laptop due 1 December 2024, in a rising market.', start: '2023-12', due: '2024-12' },
];

const series = (data as unknown as { series: [string, number][] }).series;
const level = new Map(series);
const monthMs = (ym: string) => Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 1, 16);

/** S&P level on any day, interpolated between monthly points (log-linear). */
export function levelAt(t: number): number {
  for (let i = 1; i < series.length; i++) {
    const t1 = monthMs(series[i][0]);
    if (t <= t1) {
      const t0 = monthMs(series[i - 1][0]);
      const f = Math.max(0, (t - t0) / (t1 - t0));
      return Math.exp(Math.log(series[i - 1][1]) * (1 - f) + Math.log(series[i][1]) * f);
    }
  }
  return series[series.length - 1][1];
}

export interface TimeMachineInput { scenario: string; target: number; weekly: number; profile: Profile }

export interface TimeMachineResult {
  scenario: Scenario;
  rhypen: SimResult;
  plain: { paidOut: number; series: { t: number; value: number }[] };
  market: { t: number; level: number }[];
  marketChange: number; // over the last 2 months before the due date
  deposited: number;
}

export function runTimeMachine(inp: TimeMachineInput): TimeMachineResult {
  const sc = SCENARIOS.find((s) => s.id === inp.scenario) ?? SCENARIOS[0];
  const start = monthMs(sc.start);
  const due = monthMs(sc.due);
  if (!level.has(sc.start) || !level.has(sc.due)) throw new Error('scenario outside data');
  const tickers = ['AAPLc', 'MSFTc', 'GOOGLc', 'AMZNc', 'NVDAc'];
  const base = levelAt(start);
  const priceOn = (d: number) => {
    const t = start + d * DAY_MS;
    const wd = new Date(t).getUTCDay();
    if (wd === 0 || wd === 6) return null;
    const p = (100 * levelAt(t)) / base;
    return Object.fromEntries(tickers.map((k) => [k, p]));
  };
  const deposit = { amount: inp.weekly, everyDays: 7 };
  const rhypen = simulate({ profile: inp.profile, target: inp.target, start, due, deposit, priceOn });

  // Plain app: every deposit buys stock, everything is sold on the due date.
  let units = 0, cash = 0, deposited = 0;
  const plainSeries: { t: number; value: number }[] = [];
  const market: { t: number; level: number }[] = [];
  const days = Math.round((due - start) / DAY_MS);
  let lastP = 100;
  for (let d = 0; d <= days; d++) {
    if (d % 7 === 0 && d < days) { cash += inp.weekly; deposited += inp.weekly; }
    const p = priceOn(d);
    if (p) { lastP = p.AAPLc; units += (cash * 0.998) / lastP; cash = 0; }
    const t = start + d * DAY_MS;
    plainSeries.push({ t, value: units * lastP + cash });
    market.push({ t, level: levelAt(t) });
  }
  const plainOut = Math.min(inp.target, units * lastP * 0.998 + cash);
  const twoMonthsBefore = levelAt(due - 61 * DAY_MS);
  return {
    scenario: sc,
    rhypen,
    plain: { paidOut: plainOut, series: plainSeries },
    market,
    marketChange: levelAt(due) / twoMonthsBefore - 1,
    deposited,
  };
}
