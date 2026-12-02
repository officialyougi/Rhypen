'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const Icon = ({ d, on }: { d: React.ReactNode; on: boolean }) => (
  <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke={on ? '#FFA23A' : '#CDB8FF'} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);

export function TabBar() {
  const p = usePathname();
  return (
    <nav className="tabbar" aria-label="Main">
      <Link href="/home" aria-label="Home"><Icon on={p === '/home'} d={<path d="M4 11l8-6 8 6v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z" />} /></Link>
      <Link href="/home#goals" aria-label="Goals"><Icon on={p.startsWith('/goal')} d={<><circle cx="8" cy="8" r="4" /><circle cx="16.5" cy="9.5" r="2.5" /><circle cx="11" cy="17" r="3" /></>} /></Link>
      <Link href="/new" className="plus" aria-label="New goal">
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#1B1026" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
      </Link>
      <Link href="/demo" aria-label="Time machine"><Icon on={p === '/demo'} d={<><circle cx="12" cy="12" r="8" /><path d="M12 8v4l3 2" /></>} /></Link>
      <Link href="/" aria-label="About Rhypen"><Icon on={p === '/'} d={<><circle cx="12" cy="8" r="4" /><path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>} /></Link>
    </nav>
  );
}
