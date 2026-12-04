'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { parseUnits, type Address } from 'viem';
import { useSendCalls, useWaitForCallsStatus } from 'wagmi';
import { Fruit, Harvest } from '@/components/brand';
import { GlideChart } from '@/components/GlideChart';
import { TabBar } from '@/components/TabBar';
import { erc20Abi, factoryAbi, vaultAbi } from '@/lib/abi';
import { config } from '@/lib/config';
import { SAMPLE_ACTIVITY, useActivity, useGoals } from '@/lib/goals';
import { STAGE_COLOR, STAGE_NAME, dateLabel, money, splitMoney, stageOf, timeLeftLabel } from '@/lib/format';

const paymaster = () => ({ paymasterService: { url: `${window.location.origin}/api/paymaster`, optional: true } });

export default function GoalPage() {
  const { id } = useParams<{ id: string }>();
  const { goals, sample: isExample, refetch } = useGoals();
  const goal = goals.find((g) => g.id.toLowerCase() === String(id).toLowerCase());
  const live = useActivity(String(id));
  const [add, setAdd] = useState('50');
  const [confirmExit, setConfirmExit] = useState(false);
  const { sendCalls, data: sent, isPending, error, reset } = useSendCalls();
  const status = useWaitForCallsStatus({ id: sent?.id });

  useEffect(() => { document.body.classList.add('appshell'); return () => document.body.classList.remove('appshell'); }, []);
  useEffect(() => { if (status.data?.status === 'success') { refetch(); reset(); setConfirmExit(false); } }, [status.data?.status, refetch, reset]);

  if (!goal) {
    return (
      <div className="frame" style={{ justifyContent: 'center', alignItems: 'center', textAlign: 'center', gap: 16 }}>
        <Fruit ready={0.05} color="#CDB8FF" size={120} />
        <p className="muted">We couldn’t find that goal.</p>
        <Link href="/home" className="btn btn-mango" style={{ width: 'auto' }}>Back to your goals</Link>
        <TabBar />
      </div>
    );
  }

  const sample = isExample || !!goal.reserved;
  const vault = goal.id as Address;
  const busy = isPending || status.isLoading;
  const stage = stageOf(goal.dueAt);
  const color = STAGE_COLOR[stage];
  const progress = Math.min(1, goal.value / goal.target);
  const ready = Math.min(1, goal.usdc / goal.target);
  const v = splitMoney(goal.value);
  const netCap = 0.3 * goal.stocks;
  const activity = isExample ? SAMPLE_ACTIVITY : goal.reserved ? [] : live.data ?? [];

  const deposit = () => {
    const amt = parseUnits(add || '0', 6);
    if (amt <= 0n) return;
    sendCalls({
      calls: [
        { to: config.usdc, abi: erc20Abi, functionName: 'approve', args: [config.factory!, amt] },
        { to: config.factory!, abi: factoryAbi, functionName: 'depositTo', args: [vault, amt] },
      ],
      capabilities: paymaster(),
      experimental_fallback: true,
    });
  };
  const toggleRobot = () => sendCalls({ calls: [{ to: vault, abi: vaultAbi, functionName: 'setOperatorEnabled', args: [!goal.robotOn] }], experimental_fallback: true });
  const exit = () => sendCalls({ calls: [{ to: vault, abi: vaultAbi, functionName: 'exit' }], experimental_fallback: true });

  if (goal.paid) {
    return (
      <div className="frame" style={{ background: 'var(--mango)', color: 'var(--plum)', alignItems: 'center', textAlign: 'center', gap: 14, paddingTop: 60 }}>
        <Harvest size={320} />
        <h1 className="display" style={{ margin: 0, fontSize: 52, lineHeight: 1, fontWeight: 620 }}>{goal.name} is paid.</h1>
        <p className="display num" style={{ margin: 0, fontSize: 30, fontWeight: 600 }}>{money(goal.target)}</p>
        <p style={{ margin: 0, maxWidth: 320 }}>Sent to {goal.recipient ? `${goal.recipient.slice(0, 6)}…${goal.recipient.slice(-4)}` : 'your wallet'} on the due date.{goal.debt > 0 ? ` A safety-net loan of ${money(goal.debt)} is being repaid from your next deposits.` : ''}</p>
        <Link href="/new" className="btn btn-plum" style={{ marginTop: 'auto' }}>Plant the next goal</Link>
      </div>
    );
  }

  return (
    <div className="frame light">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Link href="/home" aria-label="Back" style={{ width: 44, height: 44, borderRadius: 22, background: 'var(--pulp-2)', display: 'grid', placeItems: 'center', fontSize: 22 }}>‹</Link>
        <div style={{ flex: 1 }}>
          <h1 className="display" style={{ margin: 0, fontSize: 26, fontWeight: 600 }}>{goal.name}</h1>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--quiet)' }}>Due {dateLabel(goal.dueAt)} · {timeLeftLabel(goal.dueAt)} left</p>
        </div>
        <span className="pill" style={{ background: color, color: 'var(--plum)' }}>{STAGE_NAME[stage]}</span>
      </div>

      <div style={{ alignSelf: 'center', margin: '18px 0 6px' }}>
        <Fruit ready={ready} color={color} size={230} ring={progress}
          label={<span style={{ display: 'grid', textAlign: 'center', color: 'var(--plum)' }}>
            <span className="display num" style={{ fontSize: 34, fontWeight: 650, lineHeight: 1 }}>{v.whole}</span>
            <span style={{ fontSize: 12, fontWeight: 600 }}>of {money(goal.target, false)}</span>
          </span>} />
      </div>
      <p style={{ margin: '0 0 16px', textAlign: 'center', fontSize: 14, color: 'var(--quiet)' }}>{Math.round(progress * 100)}% funded · {Math.round(ready * 100)}% already safe in dollars</p>

      <div className="card" style={{ display: 'grid', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><b>Where your money sits</b><span style={{ color: 'var(--quiet)' }}>Plan to the due date</span></div>
        <GlideChart profile={goal.profile} start={goal.createdAt} due={goal.dueAt} height={100} />
        <div style={{ display: 'flex', gap: 14, fontSize: 13, flexWrap: 'wrap' }}>
          <span><i style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 5, background: '#B9E35A', marginRight: 6 }} />Stocks {money(goal.stocks)}</span>
          <span><i style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 5, background: '#FFA23A', marginRight: 6 }} />Dollars {money(goal.usdc)}</span>
          <span><i style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 5, background: '#1B1026', marginRight: 6 }} />Today</span>
        </div>
      </div>

      <div className="card" style={{ marginTop: 12, background: 'var(--bloom)', boxShadow: 'none', display: 'flex', gap: 12 }}>
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#1B1026" strokeWidth="2" strokeLinecap="round" aria-hidden="true" style={{ flex: 'none', marginTop: 2 }}><path d="M3 9q9 8 18 0" /><circle cx="12" cy="7" r="2.5" /></svg>
        <p style={{ margin: 0, fontSize: 14 }}>
          {goal.debt > 0
            ? <><b>Safety net in use.</b> {money(goal.debt)} borrowed so your shares weren’t sold low. It’s repaid from your next deposits or when prices recover.</>
            : <><b>Safety net is on.</b> If the market dips in the final three weeks, Rhypen can cover up to {money(netCap, false)} so your shares are never sold low.</>}
        </p>
      </div>

      <div className="card" style={{ marginTop: 12, display: 'grid', gap: 10 }}>
        <label htmlFor="add" style={{ fontSize: 13, fontWeight: 600 }}>Add money (USDC)</label>
        <div style={{ display: 'flex', gap: 8 }}>
          {['20', '50', '100'].map((a) => <button key={a} type="button" className="chip" aria-pressed={add === a} onClick={() => setAdd(a)} style={{ background: add === a ? 'var(--mango)' : 'var(--pulp-2)', color: 'var(--plum)' }}>${a}</button>)}
          <input id="add" className="input num" inputMode="decimal" value={add} onChange={(e) => setAdd(e.target.value.replace(/[^0-9.]/g, ''))}
            style={{ height: 44, background: 'var(--pulp)', color: 'var(--plum)', boxShadow: 'inset 0 0 0 1px rgba(27,16,38,.15)' }} />
        </div>
        <button type="button" className="btn btn-plum" disabled={sample || busy} onClick={deposit}>{busy ? 'Confirming…' : `Add ${money(Number(add) || 0)}`}</button>
        {goal.reserved && <p style={{ margin: 0, fontSize: 13, color: 'var(--quiet)' }}>Reserved. You can add money as soon as your spot opens; we’ll email you.</p>}
        {isExample && <p style={{ margin: 0, fontSize: 13, color: 'var(--quiet)' }}>Example goal. Create an account to plant your own.</p>}
        {error && <p style={{ margin: 0, fontSize: 13, color: '#B3261E' }}>{error.message.split('\n')[0]}</p>}
      </div>

      <section style={{ marginTop: 18, display: 'grid', gap: 12 }}>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--quiet)' }}>What Rhypen did, and why</p>
        {activity.length === 0 && <p style={{ margin: 0, fontSize: 14, color: 'var(--quiet)' }}>Nothing yet. The first rebalance happens in US market hours after your first deposit.</p>}
        {activity.map((a, i) => (
          <div key={i} style={{ display: 'grid', gridTemplateColumns: '52px minmax(0,1fr) auto', gap: 10, fontSize: 14 }}>
            <span style={{ color: 'var(--quiet)' }}>{a.at}</span>
            <span><b style={{ fontWeight: 600 }}>{a.title}</b><br /><span style={{ color: 'var(--quiet)' }}>{a.detail}</span></span>
            <span className="num" style={{ fontWeight: 600 }}>{a.amount}</span>
          </div>
        ))}
      </section>

      <section style={{ marginTop: 22, display: 'grid', gap: 10 }}>
        <button type="button" className="btn btn-ghost" disabled={sample || busy} onClick={toggleRobot} style={{ color: 'var(--plum)' }}>
          {goal.robotOn ? 'Pause automatic rebalancing' : 'Turn automatic rebalancing back on'}
        </button>
        {!confirmExit ? (
          <button type="button" className="link" style={{ color: '#B3261E', padding: 10 }} disabled={sample} onClick={() => setConfirmExit(true)}>Take everything out</button>
        ) : (
          <div className="card" role="alertdialog" aria-label="Confirm withdrawal" style={{ display: 'grid', gap: 10 }}>
            <p style={{ margin: 0, fontSize: 14 }}>This repays any safety-net loan, sends all stocks and dollars to your wallet and switches the robot off. Stocks arrive as stocks; nothing is sold.</p>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-ghost" style={{ color: 'var(--plum)' }} onClick={() => setConfirmExit(false)}>Keep saving</button>
              <button type="button" className="btn" style={{ background: '#B3261E', color: '#fff' }} disabled={busy} onClick={exit}>Take it out</button>
            </div>
          </div>
        )}
      </section>
      <TabBar />
    </div>
  );
}
