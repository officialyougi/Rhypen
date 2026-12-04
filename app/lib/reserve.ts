'use client';

import { useEffect, useState } from 'react';
import type { Profile } from '@rhypen/engine';
import { supabase, type Goal } from './goals';

export interface Reservation { id: string; owner: string; email?: string; name: string; target: number; dueAt: number; createdAt: number; profile: Profile; payTo: string }
const KEY = 'rhypen.reservations';

function readAll(): Reservation[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; }
}

export async function reserveGoal(r: Omit<Reservation, 'id' | 'createdAt'>, signIn?: string) {
  const row: Reservation = { ...r, id: `res-${Date.now().toString(36)}`, createdAt: Date.now() };
  if (supabase) {
    const { error } = await supabase.from('reservations').insert({
      owner: r.owner.toLowerCase(), email: r.email || null, name: r.name, target: r.target,
      due_at: new Date(r.dueAt).toISOString(), profile: r.profile, pay_to: r.payTo.toLowerCase(), sign_in: signIn ?? null,
    });
    if (error) throw new Error('We couldn’t save your reservation. Check your connection and try again.');
  }
  try { localStorage.setItem(KEY, JSON.stringify([...readAll(), row])); } catch { /* private mode: server copy is enough */ }
  window.dispatchEvent(new Event('rhypen:reserved'));
  return row;
}

export function useReservations(owner?: string) {
  const [list, setList] = useState<Reservation[]>([]);
  useEffect(() => {
    const load = () => setList(owner ? readAll().filter((r) => r.owner.toLowerCase() === owner.toLowerCase()) : []);
    load(); window.addEventListener('rhypen:reserved', load); window.addEventListener('storage', load);
    return () => { window.removeEventListener('rhypen:reserved', load); window.removeEventListener('storage', load); };
  }, [owner]);
  return list;
}

export const asGoal = (r: Reservation): Goal => ({
  id: r.id, name: r.name, target: r.target, dueAt: r.dueAt, createdAt: r.createdAt, profile: r.profile,
  usdc: 0, stocks: 0, debt: 0, value: 0, paid: false, robotOn: true, recipient: r.payTo, reserved: true,
});
