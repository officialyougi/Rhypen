'use client';

import { useId } from 'react';

/** The Rhypen mark: a fruit, its leaf, the glide line and the due-date dot. */
export function Mark({ size = 32, body = '#FFA23A', leaf = '#B9E35A', ink = '#1B1026', dot = '#FFF4E4' }: {
  size?: number; body?: string; leaf?: string; ink?: string; dot?: string;
}) {
  return (
    <svg viewBox="30 21 140 140" width={size} height={size} aria-hidden="true">
      <circle cx="100" cy="108" r="52" fill={body} />
      {size >= 24 && <path d="M66 82 A 40 40 0 0 1 92 66" fill="none" stroke="#FFF4E4" strokeOpacity=".5" strokeWidth="5" strokeLinecap="round" />}
      <path d="M58 134 C 76 134 84 104 106 99 S 128 96 138 96" fill="none" stroke={ink} strokeWidth="7" strokeLinecap="round" />
      <circle cx="138" cy="96" r="6.5" fill={dot} stroke={ink} strokeWidth="2.4" />
      <path d="M100 57 C 100 41 112 29 133 27 C 133 45 119 57 100 57 Z" fill={leaf} />
    </svg>
  );
}

export function Wordmark({ size = 28, color = 'currentColor' }: { size?: number; color?: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: size * 0.28 }}>
      <Mark size={size * 1.15} />
      <span className="display" style={{ fontSize: size, fontWeight: 620, letterSpacing: '-0.045em', lineHeight: 1, color }}>rhypen</span>
    </span>
  );
}

/**
 * A goal drawn as a ripening fruit. `ready` (0..1) is how much is safe in
 * dollars; the juice rises to that level in the stage colour.
 */
export function Fruit({ ready, color, size = 120, label, leaf = true, ring }: {
  ready: number; color: string; size?: number; label?: React.ReactNode; leaf?: boolean; ring?: number;
}) {
  const id = useId().replace(/:/g, '');
  const level = 160 - Math.max(0.04, Math.min(1, ready)) * 104; // circle spans y 56..160
  return (
    <div style={{ position: 'relative', width: size, height: size }}>
      <svg viewBox="30 21 140 140" width={size} height={size} role="img" aria-label={`${Math.round(ready * 100)}% ready`}>
        <defs><clipPath id={`c${id}`}><circle cx="100" cy="108" r="52" /></clipPath></defs>
        {ring !== undefined && (
          <>
            <circle cx="100" cy="108" r="66" fill="none" stroke="rgba(205,184,255,.2)" strokeWidth="3" />
            <circle cx="100" cy="108" r="66" fill="none" stroke={color} strokeWidth="3.5" strokeLinecap="round"
              strokeDasharray={414.7} strokeDashoffset={414.7 * (1 - Math.min(1, ring))} transform="rotate(-90 100 108)"
              style={{ transition: 'stroke-dashoffset 1.6s var(--ripe)' }} />
          </>
        )}
        <circle cx="100" cy="108" r="52" fill="#2E1A47" />
        <g clipPath={`url(#c${id})`}>
          <g className="fill-rise" style={{ transform: `translateY(${level}px)` }}>
            <path className="wave" d="M-100 0 Q -75 -6 -50 0 T 0 0 T 50 0 T 100 0 T 150 0 T 200 0 T 250 0 T 300 0 V 140 H -100 Z" fill={color} />
          </g>
          <path d="M66 82 A 40 40 0 0 1 92 66" fill="none" stroke="#FFF4E4" strokeOpacity=".45" strokeWidth="5" strokeLinecap="round" />
        </g>
        {leaf && <path className="leaf" d="M100 57 C 100 41 112 29 133 27 C 133 45 119 57 100 57 Z" fill="#B9E35A" />}
      </svg>
      {label && <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', paddingTop: size * 0.1 }}>{label}</div>}
    </div>
  );
}

/** Harvest: the burst of seeds on payday. */
export function Harvest({ size = 300 }: { size?: number }) {
  const seeds = Array.from({ length: 16 }, (_, i) => i);
  return (
    <svg viewBox="0 0 300 260" width={size} height={size * 0.86} role="img" aria-label="Goal paid">
      {seeds.map((i) => (
        <g key={i} style={{ transformBox: 'view-box', transformOrigin: '150px 130px', transform: `rotate(${i * 22.5}deg)` }}>
          <circle cx="150" cy="130" r={i % 2 ? 6 : 9} fill={['#B9E35A', '#FFF4E4', '#CDB8FF'][i % 3]}
            style={{ animation: `seed 1.6s var(--ripe) ${0.35 + (i % 4) * 0.05}s both` }} />
        </g>
      ))}
      <circle className="bloom-in" cx="150" cy="130" r="62" fill="#1B1026" />
      <path className="draw" style={{ ['--len' as string]: 90, animationDelay: '.5s' }} d="M122 131 L 142 151 L 180 112" fill="none" stroke="#FFA23A" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
