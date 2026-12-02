// When is it safe to trade? Only while the US stock market is open, when
// price feeds are fresh and spreads are tight. We also skip the first and last
// 15 minutes of the session, when prices jump around the most.

const HOLIDAYS = new Set([
  // 2026
  '2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19',
  '2026-07-03', '2026-09-07', '2026-11-26', '2026-12-25',
  // 2027
  '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18',
  '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24',
  // 2028
  '2028-01-17', '2028-02-21', '2028-04-14', '2028-05-29', '2028-06-19', '2028-07-04',
  '2028-09-04', '2028-11-23', '2028-12-25',
]);

// Sessions that end at 1pm New York time.
const EARLY_CLOSE = new Set(['2026-11-27', '2026-12-24', '2027-11-26', '2028-07-03', '2028-11-24']);

const fmt = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23',
});

export function newYorkParts(ms: number) {
  const p = Object.fromEntries(fmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    weekday: p.weekday as string,
    minutes: Number(p.hour) * 60 + Number(p.minute),
  };
}

export interface MarketStatus { open: boolean; tradable: boolean; reason: string }

/** open = the exchange is trading; tradable = inside our safer window. */
export function marketStatus(ms: number): MarketStatus {
  const { date, weekday, minutes } = newYorkParts(ms);
  if (weekday === 'Sat' || weekday === 'Sun') return { open: false, tradable: false, reason: 'weekend' };
  if (HOLIDAYS.has(date)) return { open: false, tradable: false, reason: 'holiday' };
  const openAt = 9 * 60 + 30;
  const closeAt = EARLY_CLOSE.has(date) ? 13 * 60 : 16 * 60;
  const open = minutes >= openAt && minutes < closeAt;
  if (!open) return { open: false, tradable: false, reason: 'outside hours' };
  const tradable = minutes >= openAt + 15 && minutes < closeAt - 15;
  return { open, tradable, reason: tradable ? 'ok' : 'edge of session' };
}

/** A price is usable only if the feed moved recently and agrees with the DEX. */
export function priceIsUsable(opts: {
  now: number; updatedAt: number; oraclePrice: number; dexPrice?: number;
  maxAgeMs?: number; maxGap?: number;
}): { ok: boolean; reason: string } {
  const maxAge = opts.maxAgeMs ?? 26 * 3_600_000; // feeds have a 24h heartbeat
  if (opts.now - opts.updatedAt > maxAge) return { ok: false, reason: 'stale feed' };
  if (opts.dexPrice !== undefined) {
    const gap = Math.abs(opts.dexPrice - opts.oraclePrice) / opts.oraclePrice;
    if (gap > (opts.maxGap ?? 0.015)) return { ok: false, reason: 'dex and oracle disagree' };
  }
  return { ok: true, reason: 'ok' };
}
