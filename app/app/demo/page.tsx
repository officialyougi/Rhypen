'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { SCENARIOS, runTimeMachine, type Profile } from '@rhypen/engine';
import { Harvest } from '@/components/brand';
import { TabBar } from '@/components/TabBar';
import { PROFILES } from '@/lib/config';
import { money } from '@/lib/format';

export default function TimeMachine() {
  const [scenario, setScenario] = useState('covid');
  const [target, setTarget] = useState(2400);
  const [weekly, setWeekly] = useState(45);
  const [profile, setProfile] = useState<Profile>('balanced');
  const [play, setPlay] = useState(1); // 0..1 playhead
  const [running, setRunning] = useState(false);
  const raf = useRef(0);

  useEffect(() => { document.body.classList.add('appshell'); return () => document.body.classList.remove('appshell'); }, []);
  const r = useMemo(() => runTimeMachine({ scenario, target, weekly, profile }), [scenario, target, weekly, profile]);

  const replay = () => {
    cancelAnimationFrame(raf.current);
    setRunning(true);
    const t0 = performance.now();
    const dur = 9000;
    const tick = (t: number) => {
      const f = Math.min(1, (t - t0) / dur);
      setPlay(f);
      if (f < 1) raf.current = requestAnimationFrame(tick); else setRunning(false);
    };
    raf.current = requestAnimationFrame(tick);
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  useEffect(() => { setPlay(1); }, [scenario, target, weekly, profile]);

  const start = r.market[0].t;
  const due = r.market[r.market.length - 1].t;
  const playT = start + (due - start) * play;
  const today = [...r.rhypen.days].reverse().find((d) => d.t <= playT) ?? r.rhypen.days[0];
  const moments = useMemo(() => {
    const seen = new Set<string>();
    return r.rhypen.days.filter((d) => d.acted && d.t <= due + 86_400_000 * 3).filter((d) => {
      const k = d.why.split(':')[0].replace(/\d+/g, '#');
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    }).slice(0, 6);
  }, [r, due]);

  const short = target - r.rhypen.paidOut;
  return (
    <div className="frame">
      <h1 className="display" style={{ margin: '4px 0 6px', fontSize: 34, lineHeight: 1.05, fontWeight: 600 }}>The time machine</h1>
      <p className="muted" style={{ margin: 0, fontSize: 15 }}>Run a Rhypen goal through real market history, and see what a plain stock app would have done on the same day.</p>

      <div style={{ display: 'flex', gap: 8, overflowX: 'auto', margin: '16px -20px 0', padding: '0 20px 4px', scrollSnapType: 'x mandatory' }}>
        {SCENARIOS.map((s) => (
          <button key={s.id} type="button" className="chip" aria-pressed={scenario === s.id} onClick={() => setScenario(s.id)} style={{ flex: 'none', scrollSnapAlign: 'start' }}>{s.title}</button>
        ))}
      </div>
      <p style={{ margin: '12px 0 0', fontSize: 15 }}>{r.scenario.blurb}</p>

      <Chart r={r} play={play} target={target} />

      <div className="card" style={{ minHeight: 76, display: 'grid', gap: 2, background: 'var(--plum-3)' }} aria-live="polite">
        <span className="faint num" style={{ fontSize: 13 }}>{new Date(today.t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} · {today.phase === 'payday' || today.phase === 'repaying' || today.phase === 'done' ? `${money(r.rhypen.paidOut, false)} paid out` : `${money(Math.max(0, today.value), false)} saved`}</span>
        <span style={{ fontSize: 15 }}>{today.why}</span>
      </div>
      <button type="button" className="btn btn-mango" style={{ marginTop: 12 }} onClick={replay} disabled={running}>{running ? 'Replaying…' : 'Replay the year'}</button>

      {play >= 1 && (
        <div className="rise-in" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 10, marginTop: 16 }}>
          <div className="card" style={{ background: short <= 0.5 ? 'var(--mango)' : 'var(--plum-2)', color: short <= 0.5 ? 'var(--plum)' : 'inherit' }}>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 600 }}>Rhypen paid</p>
            <p className="display num" style={{ margin: 0, fontSize: 32, fontWeight: 650 }}>{money(r.rhypen.paidOut, false)}</p>
            <p style={{ margin: 0, fontSize: 13 }}>{short <= 0.5 ? 'In full, on time.' : `${money(short, false)} short. Rhypen asked for it 3 weeks ahead.`}</p>
          </div>
          <div className="card">
            <p className="faint" style={{ margin: 0, fontSize: 13, fontWeight: 600 }}>Plain stock app</p>
            <p className="display num" style={{ margin: 0, fontSize: 32, fontWeight: 650 }}>{money(r.plain.paidOut, false)}</p>
            <p className="faint" style={{ margin: 0, fontSize: 13 }}>{r.plain.paidOut >= target - 0.5 ? 'Paid in full.' : `${money(target - r.plain.paidOut, false)} short, sold at the bottom.`}</p>
          </div>
        </div>
      )}
      {play >= 1 && short <= 0.5 && r.rhypen.paidOut - r.plain.paidOut > 50 && (
        <div style={{ display: 'grid', placeItems: 'center', marginTop: 4 }}><Harvest size={180} /></div>
      )}

      <section style={{ marginTop: 18, display: 'grid', gap: 14 }}>
        <div className="field"><label htmlFor="t">Goal: {money(target, false)}</label>
          <input id="t" type="range" min={500} max={10000} step={100} value={target} onChange={(e) => setTarget(Number(e.target.value))} style={{ accentColor: '#FFA23A' }} /></div>
        <div className="field"><label htmlFor="w">Saving {money(weekly, false)} a week · {money(r.deposited, false)} in total</label>
          <input id="w" type="range" min={10} max={300} step={5} value={weekly} onChange={(e) => setWeekly(Number(e.target.value))} style={{ accentColor: '#FFA23A' }} /></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {PROFILES.map((p) => <button key={p.key} type="button" className="chip" aria-pressed={profile === p.key} onClick={() => setProfile(p.key)}>{p.name}</button>)}
        </div>
      </section>

      <section style={{ marginTop: 20, display: 'grid', gap: 10 }}>
        <p className="faint" style={{ margin: 0, fontSize: 13 }}>Key moments</p>
        {moments.map((m) => (
          <div key={m.day} style={{ display: 'grid', gridTemplateColumns: '84px minmax(0,1fr)', gap: 10, fontSize: 14 }}>
            <span className="faint num">{new Date(m.t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' })}</span>
            <span>{m.why}</span>
          </div>
        ))}
        <p className="faint" style={{ margin: '6px 0 0', fontSize: 12 }}>
          Replays real monthly S&P 500 levels (Shiller data) as a stand-in for the Rhypen basket, since Coinbase stock tokens only launched in August 2026. Trades cost 0.2%, safety-net loans 8% a year. Past markets don’t predict future ones.
        </p>
      </section>
      <TabBar />
    </div>
  );
}

function Chart({ r, play, target }: { r: ReturnType<typeof runTimeMachine>; play: number; target: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(360);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el); return () => ro.disconnect();
  }, []);
  const H = 220, pad = { l: 4, r: 4, t: 18, b: 24 };
  const start = r.market[0].t, end = r.market[r.market.length - 1].t;
  const maxV = Math.max(target * 1.15, ...r.plain.series.map((p) => p.value), ...r.rhypen.days.map((d) => d.value));
  const x = (t: number) => pad.l + ((t - start) / (end - start)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - v / maxV) * (H - pad.t - pad.b);
  const cut = start + (end - start) * play;
  const path = (pts: { t: number; v: number }[]) => pts.filter((p) => p.t <= cut && p.t <= end).map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join(' ');
  const mk = r.market.map((m) => m.level);
  const lo = Math.min(...mk), hi = Math.max(...mk);
  const market = path(r.market.map((m) => ({ t: m.t, v: (maxV * 0.15) + ((m.level - lo) / (hi - lo || 1)) * maxV * 0.8 })));
  return (
    <div ref={box} style={{ position: 'relative', height: H, margin: '14px 0 12px' }}>
      <svg width={W} height={H} role="img" aria-label="Savings over time: Rhypen versus a plain stock app, with the market behind">
        <line x1={pad.l} x2={W - pad.r} y1={y(target)} y2={y(target)} stroke="#FFF4E4" strokeOpacity=".35" strokeDasharray="4 4" />
        <text x={pad.l} y={y(target) - 6} fill="#FFF4E4" fillOpacity=".6" fontSize="12">Goal {money(target, false)}</text>
        <path d={market} fill="none" stroke="#CDB8FF" strokeOpacity=".35" strokeWidth="1.5" />
        <path d={path(r.plain.series.map((p) => ({ t: p.t, v: p.value })))} fill="none" stroke="#FFF4E4" strokeOpacity=".75" strokeWidth="2" />
        <path d={path(r.rhypen.days.map((d) => ({ t: d.t, v: d.value })))} fill="none" stroke="#FFA23A" strokeWidth="3" strokeLinecap="round" />
        <line x1={x(Math.min(cut, end))} x2={x(Math.min(cut, end))} y1={pad.t} y2={H - pad.b} stroke="#FFF4E4" strokeOpacity=".25" />
        <text x={W - pad.r} y={H - 6} textAnchor="end" fill="#FFA23A" fontSize="12">Due date</text>
        <text x={pad.l} y={H - 6} fill="#FFF4E4" fillOpacity=".6" fontSize="12">{new Date(start).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}</text>
      </svg>
      <div style={{ position: 'absolute', top: 0, right: 0, display: 'flex', gap: 12, fontSize: 12 }}>
        <span style={{ color: '#FFA23A' }}>● Rhypen</span><span style={{ color: 'rgba(255,244,228,.8)' }}>● Plain app</span><span style={{ color: 'rgba(205,184,255,.6)' }}>● Market</span>
      </div>
    </div>
  );
}
