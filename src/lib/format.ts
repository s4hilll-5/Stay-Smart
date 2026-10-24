const inrFmt = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const numFmt = new Intl.NumberFormat('en-IN');

/** ₹1,23,456 (Indian digit grouping) */
export function inr(value: number): string {
  return inrFmt.format(Math.round(value || 0));
}

/** ₹4.2 L / ₹1.3 Cr / ₹12.4K for chart axes and KPI tiles */
export function inrCompact(value: number): string {
  const v = Math.abs(value);
  const sign = value < 0 ? '−' : '';
  if (v >= 1e7) return `${sign}₹${trim(v / 1e7)} Cr`;
  if (v >= 1e5) return `${sign}₹${trim(v / 1e5)} L`;
  if (v >= 1e3) return `${sign}₹${trim(v / 1e3)}K`;
  return `${sign}₹${Math.round(v)}`;
}

function trim(n: number): string {
  return n >= 100 ? Math.round(n).toString() : n.toFixed(n >= 10 ? 1 : 2).replace(/\.?0+$/, '');
}

export function num(value: number): string {
  return numFmt.format(value);
}

export function pct(value: number, digits = 1): string {
  return `${(value * 100).toFixed(digits)}%`;
}

/** Local date -> 'YYYY-MM-DD' */
export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function fromISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(iso: string, days: number): string {
  const d = fromISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function todayISO(): string {
  return toISODate(new Date());
}

export function nightsBetween(checkIn: string, checkOut: string): number {
  const a = fromISODate(checkIn).getTime();
  const b = fromISODate(checkOut).getTime();
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

const dShort = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });
const dLong = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const dMonth = new Intl.DateTimeFormat('en-IN', { month: 'short', year: '2-digit' });

export function dateShort(iso: string): string {
  return dShort.format(fromISODate(iso));
}
export function dateLong(iso: string): string {
  return dLong.format(fromISODate(iso));
}
export function monthLabel(d: Date): string {
  return dMonth.format(d);
}
export function dateTime(ms: number): string {
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(
    new Date(ms),
  );
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${num(n)} ${n === 1 ? one : many}`;
}
