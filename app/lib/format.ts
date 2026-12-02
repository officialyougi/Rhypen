import { DAY_MS, monthsLeft, stageFor, type Stage } from '@rhypen/engine';

export const STAGE_COLOR: Record<Stage, string> = {
  seed: '#B9E35A', growing: '#D6DC4C', turning: '#F0CF45', ripening: '#FFB940', ready: '#FFA23A',
};

export const STAGE_NAME: Record<Stage, string> = {
  seed: 'Seed', growing: 'Growing', turning: 'Turning', ripening: 'Ripening', ready: 'Ready',
};

export function money(n: number, cents = true) {
  const s = n.toLocaleString('en-US', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
  return `$${s}`;
}

export function splitMoney(n: number) {
  const [whole, frac] = n.toFixed(2).split('.');
  return { whole: `$${Number(whole).toLocaleString('en-US')}`, cents: `.${frac}` };
}

export function daysLeft(dueAt: number, now = Date.now()) {
  return Math.max(0, Math.ceil((dueAt - now) / DAY_MS));
}

export function timeLeftLabel(dueAt: number, now = Date.now()) {
  const d = daysLeft(dueAt, now);
  if (d === 0) return 'Due today';
  if (d < 45) return `${d} day${d === 1 ? '' : 's'}`;
  const m = Math.round(monthsLeft(now, dueAt));
  return `${m} month${m === 1 ? '' : 's'}`;
}

export function stageOf(dueAt: number, now = Date.now()) {
  return stageFor(monthsLeft(now, dueAt));
}

export function dateLabel(ms: number) {
  return new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
