import Link from 'next/link';
import { runTimeMachine } from '@rhypen/engine';
import { Fruit, Wordmark } from '@/components/brand';
import { money } from '@/lib/format';

const WHO = [
  { who: 'Workers', goal: 'A year’s rent, paid upfront', note: 'Saves automatically every payday.' },
  { who: 'Freelancers', goal: 'Rent, a new camera, the tax bill', note: 'Tops up whenever a client pays.' },
  { who: 'Parents', goal: 'University in 2038, fees every term', note: 'Relatives can gift straight into a child’s goal.' },
  { who: 'Students', goal: 'School fees, a laptop', note: 'Starts from $5.' },
  { who: 'Couples', goal: 'A wedding, a move abroad', note: 'One date, one plan, no guesswork.' },
  { who: 'Small businesses', goal: 'New equipment, a licence renewal', note: 'Money ready before the busy season.' },
];

export default function Landing() {
  const crash = runTimeMachine({ scenario: 'covid', target: 2400, weekly: 45, profile: 'balanced' });
  const slide = runTimeMachine({ scenario: 'slide', target: 2400, weekly: 45, profile: 'balanced' });
  return (
    <main>
      <header className="band" style={{ paddingBottom: 0 }}>
        <div className="wrap" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <Wordmark size={28} />
          <nav style={{ display: 'flex', gap: 20, alignItems: 'center', fontSize: 15 }}>
            <Link href="/demo" className="muted">Time machine</Link>
            <Link href="/home" className="pill" style={{ background: 'var(--mango)', color: 'var(--plum)', padding: '10px 18px' }}>Open app</Link>
          </nav>
        </div>
      </header>

      <section className="band">
        <div className="wrap hero">
          <div className="rise-in" style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            <h1 className="display" style={{ fontSize: 'clamp(44px, 7vw, 84px)', lineHeight: 0.98, margin: 0, fontWeight: 600 }}>
              Money that’s ready when it’s due.
            </h1>
            <p style={{ fontSize: 19, margin: 0, maxWidth: 540 }} className="muted">
              Save for rent, school fees or a wedding in great US companies. As the date gets closer, Rhypen ripens your money into dollars, and if the market dips at the last minute, a safety net makes sure the bill is still paid in full.
            </p>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', maxWidth: 520 }}>
              <Link href="/new" className="btn btn-mango" style={{ flex: '1 1 200px' }}>Start a goal</Link>
              <Link href="/demo" className="btn btn-ghost" style={{ flex: '1 1 200px' }}>Replay the 2020 crash</Link>
            </div>
            <p className="notice">Sign up with email, Google, a passkey or your own wallet. No seed phrase. Not available to US persons.</p>
          </div>
          <div style={{ position: 'relative', height: 'clamp(360px, 44vw, 520px)' }} aria-hidden="true">
            <div style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }}>
              <Fruit ready={0.64} color="#F0CF45" size={340} ring={0.64} />
            </div>
            <div className="float" style={{ position: 'absolute', right: '4%', top: '4%', animationDelay: '-1.5s' }}><Fruit ready={0.92} color="#FFA23A" size={110} /></div>
            <div className="float" style={{ position: 'absolute', left: '2%', bottom: '6%', animationDelay: '-3s' }}><Fruit ready={0.18} color="#B9E35A" size={90} /></div>
          </div>
        </div>
      </section>

      <section className="band" style={{ background: 'var(--pulp)', color: 'var(--plum)' }}>
        <div className="wrap" style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
          <h2 className="display" style={{ fontSize: 'clamp(32px, 4vw, 48px)', margin: 0, lineHeight: 1.05, fontWeight: 560, maxWidth: 760 }}>
            It grows, it ripens, it arrives
          </h2>
          <div className="grid3">
            {[
              { c: '#B9E35A', r: 0.2, t: 'Grows', d: 'Far from the date, your savings work in a basket of Apple, Microsoft, Alphabet, Amazon and Nvidia, held as Coinbase tokenized stocks on Base.' },
              { c: '#F0CF45', r: 0.6, t: 'Ripens', d: 'Step by step, Rhypen moves your money into digital dollars as the day gets closer. Only in US market hours, never in one big sale.' },
              { c: '#FFA23A', r: 1, t: 'Arrives', d: 'On the due date the full amount goes to you, or straight to your landlord or school. If a crash hits late, the safety net steps in.' },
            ].map((s) => (
              <div key={s.t} style={{ background: '#fff', borderRadius: 28, padding: 24, display: 'flex', flexDirection: 'column', gap: 12, boxShadow: '0 0 0 1px rgba(27,16,38,.06)' }}>
                <Fruit ready={s.r} color={s.c} size={96} />
                <h3 className="display" style={{ margin: 0, fontSize: 28, fontWeight: 560 }}>{s.t}</h3>
                <p style={{ margin: 0, color: 'var(--quiet)' }}>{s.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="band">
        <div className="wrap" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 40, alignItems: 'center' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <h2 className="display" style={{ fontSize: 'clamp(32px, 4vw, 48px)', margin: 0, lineHeight: 1.05, fontWeight: 560 }}>The safety net catches the dip, so you never sell low</h2>
            <p className="muted" style={{ margin: 0, fontSize: 17 }}>
              If the market falls in the last three weeks, Rhypen doesn’t dump your shares. It borrows the small gap against them, never more than 30% of their value, pays your bill on time, and repays the loan from your next deposits or once prices recover.
            </p>
            <Link href="/demo" className="link">Try it on real market history →</Link>
          </div>
          <div style={{ display: 'grid', gap: 12 }}>
            {[{ r: crash, label: 'Rent due 1 April 2020, the COVID crash' }, { r: slide, label: 'School fees due 1 October 2022, the long slide' }].map(({ r, label }) => (
              <div key={label} className="card" style={{ display: 'grid', gap: 10 }}>
                <p style={{ margin: 0, fontWeight: 600 }}>{label}</p>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                  <div style={{ flex: '1 1 140px' }}><p className="faint" style={{ margin: 0, fontSize: 13 }}>Rhypen paid</p><p className="display num" style={{ margin: 0, fontSize: 32, color: 'var(--mango)' }}>{money(r.rhypen.paidOut, false)}</p></div>
                  <div style={{ flex: '1 1 140px' }}><p className="faint" style={{ margin: 0, fontSize: 13 }}>A plain stock app paid</p><p className="display num" style={{ margin: 0, fontSize: 32 }}>{money(r.plain.paidOut, false)}</p></div>
                </div>
                <p className="faint" style={{ margin: 0, fontSize: 13 }}>Same $45 a week, saving for $2,400. Replayed on real S&P 500 history.</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="band" style={{ background: 'var(--plum-2)' }}>
        <div className="wrap" style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <h2 className="display" style={{ fontSize: 'clamp(32px, 4vw, 48px)', margin: 0, lineHeight: 1.05, fontWeight: 560 }}>For every big date, anywhere outside the US</h2>
          <div className="grid3">
            {WHO.map((w) => (
              <div key={w.who} style={{ background: 'var(--plum)', borderRadius: 24, padding: 20 }}>
                <p style={{ margin: 0, color: 'var(--bloom)', fontSize: 14 }}>{w.who}</p>
                <p className="display" style={{ margin: '6px 0', fontSize: 22, fontWeight: 560 }}>{w.goal}</p>
                <p className="muted" style={{ margin: 0, fontSize: 15 }}>{w.note}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="band">
        <div className="wrap" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 32 }}>
          <div>
            <h2 className="display" style={{ fontSize: 'clamp(28px, 3.4vw, 40px)', margin: '0 0 12px', lineHeight: 1.05, fontWeight: 560 }}>Your goal lives in your own vault</h2>
            <p className="muted" style={{ margin: 0 }}>Each goal is its own smart contract on Base, owned by you. Rhypen’s robot can only rebalance it inside limits written into the contract. You can switch the robot off and take everything out at any time.</p>
          </div>
          <ul style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 8 }} className="muted">
            <li>Trades must land within 1.5% of the official price.</li>
            <li>No trading on stale prices, at weekends or on US holidays.</li>
            <li>The safety net only works in the final 21 days, capped at 30% of your shares’ value.</li>
            <li>Payout only goes to the person you chose, and never before the date.</li>
          </ul>
        </div>
      </section>

      <footer className="band" style={{ borderTop: '1px solid rgba(205,184,255,.15)' }}>
        <div className="wrap" style={{ display: 'flex', justifyContent: 'space-between', gap: 20, flexWrap: 'wrap', alignItems: 'center' }}>
          <Wordmark size={22} />
          <p className="notice" style={{ margin: 0, maxWidth: 640 }}>
            Rhypen is not financial advice. Stocks can lose value, and the safety net reduces but does not remove that risk. Coinbase tokenized stocks are not available to US persons, and neither is Rhypen.
          </p>
        </div>
      </footer>
    </main>
  );
}
