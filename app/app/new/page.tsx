'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { isAddress, parseUnits, type Address } from 'viem';
import { useAccount, useSendCalls, useWaitForCallsStatus } from 'wagmi';
import { getCurrentUser } from '@coinbase/cdp-core';
import { monthsLeft, DAY_MS, type Profile } from '@rhypen/engine';
import { Fruit } from '@/components/brand';
import { GlideChart } from '@/components/GlideChart';
import { SignIn } from '@/components/SignIn';
import { factoryAbi } from '@/lib/abi';
import { PROFILES, config, isLive } from '@/lib/config';
import { STAGE_COLOR, dateLabel, money, stageOf } from '@/lib/format';
import { reserveGoal } from '@/lib/reserve';

const TEMPLATES = [
  { key: 'rent', label: 'Rent', name: 'Rent', months: 12, amount: 2400 },
  { key: 'fees', label: 'School fees', name: 'School fees', months: 5, amount: 800 },
  { key: 'child', label: 'My child’s future', name: 'University fund', months: 120, amount: 20000 },
  { key: 'wedding', label: 'Wedding', name: 'Our wedding', months: 14, amount: 6000 },
  { key: 'move', label: 'Moving abroad', name: 'Moving abroad', months: 18, amount: 5000 },
  { key: 'laptop', label: 'Laptop or phone', name: 'New laptop', months: 9, amount: 1500 },
  { key: 'tax', label: 'Tax bill', name: 'Tax bill', months: 10, amount: 1200 },
  { key: 'biz', label: 'Business equipment', name: 'New equipment', months: 8, amount: 3000 },
  { key: 'other', label: 'Something else', name: 'My goal', months: 12, amount: 1000 },
];

const STEPS = ['What for', 'How much', 'How bold', 'Who gets paid', 'Review'];

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export default function NewGoal() {
  const router = useRouter();
  const { address, isConnected, connector } = useAccount();
  const [step, setStep] = useState(0);
  const [tpl, setTpl] = useState(TEMPLATES[0]);
  const [name, setName] = useState('Rent');
  const [amount, setAmount] = useState('2400');
  const [due, setDue] = useState(iso(Date.now() + 365 * DAY_MS));
  const [profile, setProfile] = useState<Profile>('balanced');
  const [payTo, setPayTo] = useState<'me' | 'other'>('me');
  const [other, setOther] = useState('');
  const [eligible, setEligible] = useState(false);
  const { sendCalls, data: sent, isPending, error } = useSendCalls();
  const [email, setEmail] = useState('');
  const [reserving, setReserving] = useState(false);
  const [reserved, setReserved] = useState(false);
  const [reserveErr, setReserveErr] = useState<string | null>(null);
  const emailOk = /^\S+@\S+\.\S+$/.test(email.trim());

  // Email and Google accounts already gave us their email; fill it in.
  useEffect(() => {
    if (connector?.id !== 'cdp-embedded-wallet') return;
    getCurrentUser().then((u) => { const m = u?.authenticationMethods; const e = m?.email?.email ?? m?.google?.email; if (e) setEmail((x) => x || e); }).catch(() => {});
  }, [connector?.id]);

  const reserve = async () => {
    if (!address || !recipient) return;
    setReserving(true); setReserveErr(null);
    try {
      await reserveGoal({ owner: address, email: email.trim(), name: name.trim(), target, dueAt, profile, payTo: recipient }, connector?.name);
      setReserved(true);
    } catch (e) { setReserveErr((e as Error).message); } finally { setReserving(false); }
  };
  const status = useWaitForCallsStatus({ id: sent?.id });

  useEffect(() => { document.body.classList.add('appshell'); return () => document.body.classList.remove('appshell'); }, []);
  useEffect(() => { if (status.data?.status === 'success') router.push('/home'); }, [status.data?.status, router]);

  const dueAt = new Date(`${due}T12:00:00Z`).getTime();
  const target = Number(amount) || 0;
  const months = monthsLeft(Date.now(), dueAt);
  const weeks = Math.max(1, Math.round((dueAt - Date.now()) / (7 * DAY_MS)));
  const weekly = target / weeks;
  const tooSoon = months < 1;
  const recommended: Profile = months < 6 ? 'careful' : months < 12 ? 'balanced' : 'bold';
  const recipient = (payTo === 'me' ? address : other) as Address | undefined;
  const okRecipient = payTo === 'me' || isAddress(other);

  const canNext = [
    true,
    target >= 10 && !tooSoon && name.trim().length > 0,
    true,
    okRecipient,
    eligible,
  ][step];

  const pick = (t: (typeof TEMPLATES)[number]) => {
    setTpl(t); setName(t.name); setAmount(String(t.amount));
    setDue(iso(Date.now() + t.months * 30.44 * DAY_MS));
    setProfile(t.months < 6 ? 'careful' : t.months < 12 ? 'balanced' : 'balanced');
  };

  const create = () => {
    if (!config.factory || !recipient) return;
    sendCalls({
      calls: [{
        to: config.factory, abi: factoryAbi, functionName: 'createGoal',
        args: [name.trim(), parseUnits(String(target), 6), BigInt(Math.floor(dueAt / 1000)), recipient, PROFILES.find((p) => p.key === profile)!.id, config.basket],
      }],
      capabilities: { paymasterService: { url: `${window.location.origin}/api/paymaster`, optional: true } },
      experimental_fallback: true,
    });
  };

  const color = STAGE_COLOR[stageOf(dueAt)];
  const preview = useMemo(() => <Fruit ready={0.06} color={color} size={120} />, [color]);
  if (reserved) {
    return (
      <div className="frame" style={{ justifyContent: 'center', alignItems: 'center', textAlign: 'center', gap: 16 }}>
        <div className="rise-in"><Fruit ready={0.12} color={color} size={170} /></div>
        <h1 className="display" style={{ margin: 0, fontSize: 38, lineHeight: 1.05, fontWeight: 600 }}>{name} is reserved.</h1>
        <p className="muted" style={{ margin: 0, maxWidth: 340 }}>{money(target, false)} by {dateLabel(dueAt)}. We’ll email <b style={{ color: 'var(--pulp)' }}>{email.trim()}</b> as soon as your spot opens.</p>
        <Link href="/home" className="btn btn-mango" style={{ marginTop: 8 }}>See my goals</Link>
        <Link href="/demo" className="link">Replay this plan on real market history</Link>
      </div>
    );
  }

  return (
    <div className="frame">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        {step > 0 ? (
          <button type="button" onClick={() => setStep(step - 1)} aria-label="Back" className="btn-soft" style={{ width: 44, height: 44, borderRadius: 22, border: 0 }}>‹</button>
        ) : (
          <Link href="/home" aria-label="Close" className="btn-soft" style={{ width: 44, height: 44, borderRadius: 22, display: 'grid', placeItems: 'center' }}>×</Link>
        )}
        <div style={{ flex: 1, display: 'grid', gridTemplateColumns: `repeat(${STEPS.length}, minmax(0, 1fr))`, gap: 6 }} aria-label={`Step ${step + 1} of ${STEPS.length}`}>
          {STEPS.map((s, i) => <div key={s} style={{ height: 6, borderRadius: 3, background: i <= step ? 'var(--mango)' : 'var(--plum-3)', transition: 'background .4s' }} />)}
        </div>
      </div>

      <div key={step} className="rise-in" style={{ display: 'flex', flexDirection: 'column', gap: 18, marginTop: 24, flex: 1 }}>
        {step === 0 && (
          <>
            <h1 className="display" style={{ margin: 0, fontSize: 36, lineHeight: 1.05, fontWeight: 600 }}>What are you saving for?</h1>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {TEMPLATES.map((t) => (
                <button key={t.key} type="button" className="chip" aria-pressed={tpl.key === t.key} onClick={() => pick(t)}>{t.label}</button>
              ))}
            </div>
            {tpl.key === 'child' && <p className="muted" style={{ margin: 0, fontSize: 14 }}>You own the goal and control everything. Your child is who it’s for, and you can hand it over when they turn 18.</p>}
          </>
        )}

        {step === 1 && (
          <>
            <h1 className="display" style={{ margin: 0, fontSize: 36, lineHeight: 1.05, fontWeight: 600 }}>How much, and when?</h1>
            <div className="field"><label htmlFor="name">Name</label><input id="name" className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></div>
            <div className="field"><label htmlFor="amount">Amount in US dollars</label><input id="amount" className="input num" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ''))} /></div>
            <div className="field"><label htmlFor="due">Due date</label><input id="due" type="date" className="input" value={due} min={iso(Date.now() + 31 * DAY_MS)} onChange={(e) => setDue(e.target.value)} /></div>
            <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              {preview}
              <div>
                {tooSoon ? <p style={{ margin: 0 }}>Pick a date at least a month away. For anything sooner, plain dollars are safer.</p> : (
                  <><p style={{ margin: 0 }}>About <b className="num">{money(weekly)}</b> a week gets you there.</p>
                    <p className="muted" style={{ margin: '4px 0 0', fontSize: 14 }}>{weeks} weeks · due {dateLabel(dueAt)}</p></>
                )}
              </div>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h1 className="display" style={{ margin: 0, fontSize: 36, lineHeight: 1.05, fontWeight: 600 }}>How bold should it be?</h1>
            {PROFILES.map((p) => (
              <button key={p.key} type="button" onClick={() => setProfile(p.key)} className="card" aria-pressed={profile === p.key}
                style={{ textAlign: 'left', border: 0, boxShadow: profile === p.key ? 'inset 0 0 0 2px var(--mango)' : 'none', display: 'grid', gap: 8 }}>
                <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="display" style={{ fontSize: 22, fontWeight: 600 }}>{p.name}</span>
                  {recommended === p.key && <span className="pill" style={{ background: 'var(--plum-3)', color: 'var(--sprout)' }}>Suggested</span>}
                </span>
                <span className="muted" style={{ fontSize: 14 }}>{p.blurb}</span>
                <GlideChart profile={p.key} start={Date.now()} due={dueAt} height={56} />
              </button>
            ))}
          </>
        )}

        {step === 3 && (
          <>
            <h1 className="display" style={{ margin: 0, fontSize: 36, lineHeight: 1.05, fontWeight: 600 }}>Who gets paid on the day?</h1>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="chip" aria-pressed={payTo === 'me'} onClick={() => setPayTo('me')}>Me</button>
              <button type="button" className="chip" aria-pressed={payTo === 'other'} onClick={() => setPayTo('other')}>Landlord, school or someone else</button>
            </div>
            {payTo === 'other' && (
              <div className="field"><label htmlFor="to">Their Base wallet address</label>
                <input id="to" className="input" placeholder="0x…" value={other} onChange={(e) => setOther(e.target.value.trim())} />
                {other && !isAddress(other) && <span style={{ color: 'var(--coral)', fontSize: 13 }}>That doesn’t look like a wallet address.</span>}
              </div>
            )}
            <p className="muted" style={{ margin: 0, fontSize: 14 }}>Only this address can receive the payout, and never before the due date. You can change it later.</p>
          </>
        )}

        {step === 4 && (
          <>
            <h1 className="display" style={{ margin: 0, fontSize: 36, lineHeight: 1.05, fontWeight: 600 }}>Ready to plant it?</h1>
            <div className="card" style={{ display: 'grid', gap: 10 }}>
              <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>{preview}
                <div><p className="display" style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>{name}</p>
                  <p className="muted num" style={{ margin: 0 }}>{money(target, false)} · due {dateLabel(dueAt)}</p></div>
              </div>
              <p className="muted" style={{ margin: 0, fontSize: 14 }}>{PROFILES.find((p) => p.key === profile)!.name} plan · pays {payTo === 'me' ? 'you' : `${other.slice(0, 6)}…${other.slice(-4)}`} · safety net on</p>
            </div>
            <label style={{ display: 'flex', gap: 12, alignItems: 'flex-start', fontSize: 14 }}>
              <input type="checkbox" checked={eligible} onChange={(e) => setEligible(e.target.checked)} style={{ width: 22, height: 22, marginTop: 1, accentColor: '#FFA23A' }} />
              <span>I’m not a US person and I don’t live in a country where Coinbase tokenized stocks are restricted. I understand stocks can lose value.</span>
            </label>
            {!isConnected && (
              <div className="card" style={{ display: 'grid', gap: 12 }}>
                <p style={{ margin: 0, fontSize: 15 }}>Create a free account to save this goal. Email, Google, a passkey or your own wallet.</p>
                <SignIn />
              </div>
            )}
            {!isLive && isConnected && (
              <div className="card" style={{ display: 'grid', gap: 10, background: 'var(--plum-3)' }}>
                <p style={{ margin: 0, fontSize: 15 }}>Rhypen is opening to early members in waves. Reserve this goal and we’ll email you the moment you can start adding money.</p>
                <label htmlFor="res-email" style={{ fontSize: 13, fontWeight: 600 }}>Your email</label>
                <input id="res-email" className="input" type="email" autoComplete="email" placeholder="you@email.com" value={email} onChange={(e) => setEmail(e.target.value)} />
                {reserveErr && <p style={{ margin: 0, color: 'var(--coral)', fontSize: 13 }}>{reserveErr}</p>}
              </div>
            )}
            {error && <p style={{ margin: 0, color: 'var(--coral)', fontSize: 13 }}>{error.message.split('\n')[0]}</p>}
          </>
        )}
      </div>

      <div style={{ marginTop: 20 }}>
        {step < 4 ? (
          <button type="button" className="btn btn-mango" disabled={!canNext} onClick={() => setStep(step + 1)}>Continue</button>
        ) : isLive ? (
          <button type="button" className="btn btn-mango" disabled={!eligible || !isConnected || isPending || status.isLoading} onClick={create}>
            {isPending || status.isLoading ? 'Planting…' : 'Create goal'}
          </button>
        ) : (
          <button type="button" className="btn btn-mango" disabled={!eligible || !isConnected || !emailOk || reserving} onClick={reserve}>
            {reserving ? 'Reserving…' : 'Reserve my goal'}
          </button>
        )}
      </div>
    </div>
  );
}
