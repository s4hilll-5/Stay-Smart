import type { Booking, PaymentMethod, StayType } from '../types';
import { PLATFORM_COMMISSION } from './pricing';
import { monthLabel, toISODate } from './format';

export type Range = '30d' | '90d' | '12m' | 'all';
export const RANGE_LABEL: Record<Range, string> = { '30d': 'Last 30 days', '90d': 'Last 90 days', '12m': 'Last 12 months', all: 'All time' };
const RANGE_DAYS: Record<Range, number> = { '30d': 30, '90d': 90, '12m': 365, all: 36500 };

export interface Kpis {
  gbv: number; // gross booking value incl. GST, excluding cancellations
  net: number; // room revenue excl. GST
  gst: number;
  gst5: number;
  gst18: number;
  earnings: number; // commission on partner stays + 100% of hosted
  bookings: number;
  cancelled: number;
  roomNights: number;
  adr: number;
  avgStay: number;
  avgLead: number;
  avgValue: number;
  cancelRate: number;
  payMix: Record<PaymentMethod, number>;
}

export function inRange(b: Booking, range: Range, now = Date.now(), offsetPeriods = 0) {
  const span = RANGE_DAYS[range] * 86_400_000;
  const end = now - offsetPeriods * span;
  return b.createdAt <= end && b.createdAt > end - span;
}

export function kpis(list: Booking[]): Kpis {
  const live = list.filter((b) => b.status !== 'cancelled');
  const sum = (f: (b: Booking) => number, arr = live) => arr.reduce((s, b) => s + f(b), 0);
  const net = sum((b) => b.subtotal);
  const roomNights = sum((b) => b.nights * b.rooms);
  const payMix: Record<PaymentMethod, number> = { upi: 0, card: 0, pay_at_hotel: 0 };
  for (const b of live) payMix[b.paymentMethod]++;
  return {
    gbv: sum((b) => b.total),
    net,
    gst: sum((b) => b.gst),
    gst5: sum((b) => (b.gstRate === 5 ? b.gst : 0)),
    gst18: sum((b) => (b.gstRate === 18 ? b.gst : 0)),
    earnings: sum((b) => (b.hotelSource === 'hosted' ? b.subtotal : b.subtotal * PLATFORM_COMMISSION)),
    bookings: live.length,
    cancelled: list.length - live.length,
    roomNights,
    adr: roomNights ? net / roomNights : 0,
    avgStay: live.length ? sum((b) => b.nights) / live.length : 0,
    avgLead: live.length
      ? sum((b) => Math.max(0, (new Date(b.checkIn + 'T12:00:00').getTime() - b.createdAt) / 86_400_000)) / live.length
      : 0,
    avgValue: live.length ? sum((b) => b.total) / live.length : 0,
    cancelRate: list.length ? (list.length - live.length) / list.length : 0,
    payMix,
  };
}

export interface Bucket {
  label: string;
  net: number;
  gst: number;
  bookings: number;
}

/** Buckets bookings by the date they were made: daily for 30 days, weekly for 90, monthly otherwise. */
export function timeline(list: Booking[], range: Range, now = new Date()): Bucket[] {
  const live = list.filter((b) => b.status !== 'cancelled');
  if (range === '30d') {
    const out: Bucket[] = [];
    const map = new Map<string, Bucket>();
    for (let i = 29; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const k = toISODate(d);
      const bk = { label: `${d.getDate()} ${d.toLocaleString('en-IN', { month: 'short' })}`, net: 0, gst: 0, bookings: 0 };
      map.set(k, bk);
      out.push(bk);
    }
    for (const b of live) {
      const bk = map.get(toISODate(new Date(b.createdAt)));
      if (bk) add(bk, b);
    }
    return out;
  }
  if (range === '90d') {
    const out: Bucket[] = [];
    const start = new Date(now);
    start.setDate(start.getDate() - 7 * 13 + 1);
    for (let w = 0; w < 13; w++) {
      const d = new Date(start);
      d.setDate(d.getDate() + w * 7);
      out.push({ label: `${d.getDate()} ${d.toLocaleString('en-IN', { month: 'short' })}`, net: 0, gst: 0, bookings: 0 });
    }
    for (const b of live) {
      const w = Math.floor((b.createdAt - start.getTime()) / (7 * 86_400_000));
      if (w >= 0 && w < 13) add(out[w], b);
    }
    return out;
  }
  const months = range === 'all' ? Math.max(12, monthsSpan(live, now)) : 12;
  const out: Bucket[] = [];
  const keyOf = (d: Date) => `${d.getFullYear()}-${d.getMonth()}`;
  const map = new Map<string, Bucket>();
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const bk = { label: monthLabel(d), net: 0, gst: 0, bookings: 0 };
    map.set(keyOf(d), bk);
    out.push(bk);
  }
  for (const b of live) {
    const bk = map.get(keyOf(new Date(b.createdAt)));
    if (bk) add(bk, b);
  }
  return out;
}

function monthsSpan(list: Booking[], now: Date) {
  if (!list.length) return 12;
  const first = new Date(Math.min(...list.map((b) => b.createdAt)));
  return (now.getFullYear() - first.getFullYear()) * 12 + now.getMonth() - first.getMonth() + 1;
}

function add(bk: Bucket, b: Booking) {
  bk.net += b.subtotal;
  bk.gst += b.gst;
  bk.bookings += 1;
}

export function groupBy<K extends string>(list: Booking[], key: (b: Booking) => K) {
  const m = new Map<K, { key: K; net: number; bookings: number; roomNights: number; gbv: number }>();
  for (const b of list) {
    if (b.status === 'cancelled') continue;
    const k = key(b);
    const row = m.get(k) ?? { key: k, net: 0, bookings: 0, roomNights: 0, gbv: 0 };
    row.net += b.subtotal;
    row.gbv += b.total;
    row.bookings += 1;
    row.roomNights += b.nights * b.rooms;
    m.set(k, row);
  }
  return [...m.values()].sort((a, b) => b.net - a.net);
}

export function byType(list: Booking[]) {
  return groupBy<StayType>(list, (b) => b.hotelType);
}

export function toCsv(list: Booking[]): string {
  const cols: (keyof Booking)[] = [
    'id', 'createdAt', 'status', 'hotelName', 'hotelCity', 'hotelState', 'hotelType', 'roomName', 'checkIn', 'checkOut', 'nights', 'rooms',
    'guests', 'pricePerNight', 'subtotal', 'gstRate', 'gst', 'total', 'paymentMethod', 'paymentStatus', 'guestName', 'userEmail', 'isSample',
  ];
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(','), ...list.map((b) => cols.map((c) => esc(c === 'createdAt' ? new Date(b.createdAt).toISOString() : b[c])).join(','))].join('\n');
}
