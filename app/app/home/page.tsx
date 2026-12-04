'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { useAccount } from 'wagmi';
import { Fruit, Mark } from '@/components/brand';
import { SignIn } from '@/components/SignIn';
import { TabBar } from '@/components/TabBar';
import { useGoals, SAMPLE_ACTIVITY } from '@/lib/goals';
import { isLive } from '@/lib/config';
import { STAGE_COLOR, splitMoney, stageOf, timeLeftLabel, money } from '@/lib/format';

const SPOTS = [
  { left: '4%', top: 16, size: 140 },
  { left: '56%', top: 0, size: 112 },
  { left: '60%', top: 168, size: 84 },
  { left: '18%', top: 196, size: 76 },
];

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export default function Home() {
  const { isConnected } = useAccount();
  const { goals, sample, loading } = useGoals();
  useEffect(() => { document.body.classList.add('appshell'); return () => document.body.classList.remove('appshell'); }, []);
  const total = goals.reduce((a, g) => a + g.value, 0);
  const t = splitMoney(total);
  const next = [...goals].filter((g) => !g.paid).sort((a, b) => a.dueAt - b.dueAt)[0];

  return (
    <div className="frame">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Mark size={26} /><span className="muted" style={{ fontSize: 15 }}>{greeting()}</span></span>
        <SignIn compact />
      </div>

      {sample && !isConnected && (
        <div className="card rise-in" style={{ marginTop: 14, background: 'var(--plum-3)', display: 'grid', gap: 12 }}>
          <p style={{ margin: 0, fontSize: 15 }}>These are example goals. Create an account to plant your own.</p>
          <SignIn />
        </div>
      )}
      {!isLive && isConnected && goals.length > 0 && (
        <div className="card rise-in" style={{ marginTop: 14, background: 'var(--plum-3)' }}>
          <p style={{ margin: 0, fontSize: 15 }}>You’re on the early list. We’ll let you know the moment you can start adding money.</p>
        </div>
      )}

      <p className="muted" style={{ margin: '18px 0 0', fontSize: 14 }}>Saved across {goals.length} goal{goals.length === 1 ? '' : 's'}</p>
      <p className="display num" style={{ margin: 0, fontSize: 48, lineHeight: 1, fontWeight: 600 }}>{t.whole}<span className="cents">{t.cents}</span></p>

      <div id="goals" style={{ position: 'relative', height: 300, marginTop: 10 }}>
        {loading && <p className="muted">Loading your goals…</p>}
        {!loading && goals.length === 0 && (
          <div style={{ display: 'grid', placeItems: 'center', height: '100%', textAlign: 'center', gap: 12 }}>
            <Fruit ready={0.05} color="#B9E35A" size={120} />
            <p className="muted" style={{ margin: 0 }}>No goals yet. Plant your first one.</p>
            <Link href="/new" className="btn btn-mango" style={{ width: 'auto' }}>Start a goal</Link>
          </div>
        )}
        {goals.slice(0, 4).map((g, i) => {
          const s = SPOTS[i];
          const ready = Math.min(1, g.usdc / g.target);
          return (
            <Link key={g.id} href={`/goal/${g.id}`} className="float"
              style={{ position: 'absolute', left: s.left, top: s.top, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, animationDelay: `${-i * 1.4}s` }}>
              <Fruit ready={ready} color={STAGE_COLOR[stageOf(g.dueAt)]} size={s.size}
                label={<span className="display" style={{ color: 'var(--plum)', fontWeight: 650, fontSize: s.size / 5.5 }}>{Math.round(ready * 100)}%</span>} />
              <span style={{ fontSize: 14, fontWeight: 600 }}>{g.name}</span>
              <span className="faint" style={{ fontSize: 12, marginTop: -4 }}>{timeLeftLabel(g.dueAt)}</span>
            </Link>
          );
        })}
      </div>

      {next && (
        <Link href={`/goal/${next.id}`} className="card rise-in" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <svg viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
            <circle cx="22" cy="22" r="18" fill="none" stroke="#3E2A57" strokeWidth="5" />
            <circle cx="22" cy="22" r="18" fill="none" stroke="#FFA23A" strokeWidth="5" strokeLinecap="round" strokeDasharray="113" strokeDashoffset={113 * (1 - Math.min(1, next.value / next.target))} transform="rotate(-90 22 22)" />
          </svg>
          <div style={{ flex: 1 }}>
            <p style={{ margin: 0, fontWeight: 600 }}>{next.name} is {next.reserved ? 'reserved' : next.value >= next.target ? 'fully funded' : 'on its way'}</p>
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>{next.reserved ? `${money(next.target, false)} by ${timeLeftLabel(next.dueAt)} from now` : `${money(Math.max(0, next.target - next.value), false)} to go · ${timeLeftLabel(next.dueAt)} left`}</p>
          </div>
          <span className="link" style={{ fontSize: 14 }}>Open</span>
        </Link>
      )}

      <section style={{ marginTop: 22, display: 'grid', gap: 12 }}>
        <p className="faint" style={{ margin: 0, fontSize: 13 }}>Recent</p>
        {(sample ? SAMPLE_ACTIVITY : []).slice(0, 3).map((a) => (
          <div key={a.title} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 15 }}>
            <span>{a.title}</span>
            <span className="num" style={{ color: a.tone === 'sprout' ? 'var(--sprout)' : a.tone === 'mango' ? 'var(--mango)' : 'var(--bloom)' }}>{a.amount}</span>
          </div>
        ))}
        {!sample && <p className="muted" style={{ margin: 0, fontSize: 14 }}>Every move Rhypen makes shows up inside each goal, with the reason.</p>}
      </section>
      <TabBar />
    </div>
  );
}
