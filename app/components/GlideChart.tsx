'use client';

import { targetStockShare, monthsLeft, type Profile } from '@rhypen/engine';

/** Where the money sits over time: stocks (sprout) shrinking into dollars (mango). */
export function GlideChart({ profile, start, due, now = Date.now(), height = 120 }: {
  profile: Profile; start: number; due: number; now?: number; height?: number;
}) {
  const W = 300, H = 110, N = 60;
  const pts = Array.from({ length: N + 1 }, (_, i) => {
    const t = start + ((due - start) * i) / N;
    const share = targetStockShare(profile, monthsLeft(t, due));
    return [(i / N) * W, share * H] as const; // y from top = stock share
  });
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const stocks = `M0 0 ${pts.map(([x, y]) => `L${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')} L${W} 0 Z`;
  const dollars = `${line} L${W} ${H} L0 ${H} Z`;
  const f = Math.min(1, Math.max(0, (now - start) / (due - start)));
  const todayX = f * W;
  const todayY = targetStockShare(profile, monthsLeft(now, due)) * H;
  const months = [0, 0.25, 0.5, 0.75, 1].map((q) => new Date(start + (due - start) * q).toLocaleDateString('en-GB', { month: 'short' }));
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={height} preserveAspectRatio="none" role="img"
        aria-label="Share in stocks shrinks to zero as the due date approaches, while dollars grow to 100%">
        <path d={dollars} fill="#FFA23A" />
        <path d={stocks} fill="#B9E35A" />
        <line x1={todayX} y1="0" x2={todayX} y2={H} stroke="#1B1026" strokeWidth="1.5" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
        <circle cx={todayX} cy={todayY} r="4.5" fill="#1B1026" />
      </svg>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginTop: 6, opacity: 0.7 }}>
        {months.map((m, i) => <span key={i}>{m}</span>)}
      </div>
    </div>
  );
}
