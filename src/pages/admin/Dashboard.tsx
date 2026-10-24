import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowDownRight, ArrowUpRight, Download, RefreshCw, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useCatalog } from '../../context/CatalogContext';
import { api, friendlyError, isDemo } from '../../services';
import { Spinner } from '../../components/ui';
import { byType, groupBy, inRange, kpis, RANGE_LABEL, timeline, toCsv, type Range } from '../../lib/insights';
import { dateShort, inr, inrCompact, num, pct } from '../../lib/format';
import { PLATFORM_COMMISSION } from '../../lib/pricing';
import type { Booking } from '../../types';

const NET = '#3B4A92';
const GST = '#E58F0B';
const AXIS = { fontSize: 12, fill: '#5B6178', fontFamily: 'Mukta, sans-serif' };

export default function Dashboard() {
  const { user } = useAuth();
  const { hotels } = useCatalog();
  const [all, setAll] = useState<Booking[] | null>(null);
  const [range, setRange] = useState<Range>('12m');
  const [scope, setScope] = useState<'all' | 'mine'>('all');
  const [busy, setBusy] = useState(false);

  const load = () =>
    api
      .listAllBookings()
      .then(setAll)
      .catch((e) => {
        toast.error(friendlyError(e));
        setAll([]);
      });
  useEffect(() => {
    load();
  }, []);

  const scoped = useMemo(
    () => (all ?? []).filter((b) => scope === 'all' || (b.hotelSource === 'hosted' && (!b.ownerId || b.ownerId === user?.uid))),
    [all, scope, user?.uid],
  );
  const now = Date.now();
  const current = useMemo(() => scoped.filter((b) => inRange(b, range, now)), [scoped, range]); // eslint-disable-line react-hooks/exhaustive-deps
  const previous = useMemo(() => (range === 'all' ? [] : scoped.filter((b) => inRange(b, range, now, 1))), [scoped, range]); // eslint-disable-line react-hooks/exhaustive-deps
  const k = useMemo(() => kpis(current), [current]);
  const kPrev = useMemo(() => kpis(previous), [previous]);
  const series = useMemo(() => timeline(current, range), [current, range]);
  const types = useMemo(() => byType(current).map((r) => ({ name: r.key, net: r.net, bookings: r.bookings })), [current]);
  const cities = useMemo(() => groupBy(current, (b) => b.hotelCity).slice(0, 8).map((r) => ({ name: r.key, net: r.net, bookings: r.bookings })), [current]);
  const props = useMemo(() => {
    const rows = groupBy(current, (b) => b.hotelId).slice(0, 8);
    const meta = new Map(current.map((b) => [b.hotelId, b]));
    return rows.map((r) => ({ ...r, b: meta.get(r.key)! }));
  }, [current]);
  const recent = useMemo(() => [...scoped].sort((a, b) => b.createdAt - a.createdAt).slice(0, 7), [scoped]);
  const samples = (all ?? []).filter((b) => b.isSample).length;

  if (!all) return <Spinner label="Crunching your numbers" />;

  const seed = async () => {
    if (!user) return;
    setBusy(true);
    try {
      const n = await api.seedSampleBookings(hotels, user);
      toast.success(`Added ${n} sample bookings`);
      await load();
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };
  const clear = async () => {
    setBusy(true);
    try {
      const n = await api.clearSampleBookings();
      toast.success(`Removed ${n} sample bookings`);
      await load();
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };
  const exportCsv = () => {
    const blob = new Blob([toCsv(current)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `staysmart-bookings-${range}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const delta = (a: number, b: number) => (range === 'all' || !b ? null : (a - b) / b);

  return (
    <div className="px-4 py-6 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Business insights</h1>
          <p className="text-ink-muted">
            {RANGE_LABEL[range]} · by booking date · all amounts in ₹{scope === 'mine' ? ' · your hosted properties only' : ''}
          </p>
        </div>
        <button className="btn-ghost" onClick={exportCsv} disabled={!current.length}>
          <Download className="h-4 w-4" /> Export CSV
        </button>
      </div>

      {/* Filters: one row */}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        {(Object.keys(RANGE_LABEL) as Range[]).map((r) => (
          <button key={r} className={`chip ${range === r ? 'chip-on' : ''}`} onClick={() => setRange(r)} aria-pressed={range === r}>
            {RANGE_LABEL[r]}
          </button>
        ))}
        <span className="mx-1 hidden h-6 w-px bg-line sm:block" />
        <button className={`chip ${scope === 'all' ? 'chip-on' : ''}`} onClick={() => setScope('all')} aria-pressed={scope === 'all'}>
          All stays
        </button>
        <button className={`chip ${scope === 'mine' ? 'chip-on' : ''}`} onClick={() => setScope('mine')} aria-pressed={scope === 'mine'}>
          My hosted properties
        </button>
      </div>

      {/* Hero number + KPI tiles */}
      <div className="mt-6 grid gap-4 xl:grid-cols-[1.2fr_2fr]">
        <div className="rounded-2xl bg-neel p-6 text-white">
          <p className="text-sm font-semibold text-neel-200">Gross booking value</p>
          <p className="tnum mt-1 text-[44px] font-extrabold leading-none">{inr(k.gbv)}</p>
          <Delta value={delta(k.gbv, kPrev.gbv)} dark />
          <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-white/15 pt-4 text-sm">
            <div>
              <dt className="text-neel-200">Room revenue (ex-GST)</dt>
              <dd className="tnum text-lg font-bold">{inr(k.net)}</dd>
            </div>
            <div>
              <dt className="text-neel-200">Stay-Smart earnings</dt>
              <dd className="tnum text-lg font-bold">{inr(k.earnings)}</dd>
            </div>
          </dl>
          <p className="mt-3 text-xs text-neel-300">
            Earnings = {Math.round(PLATFORM_COMMISSION * 100)}% commission on partner stays + 100% of room revenue from properties you host.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
          <Tile label="Confirmed bookings" value={num(k.bookings)} delta={delta(k.bookings, kPrev.bookings)} />
          <Tile label="Room nights sold" value={num(k.roomNights)} delta={delta(k.roomNights, kPrev.roomNights)} />
          <Tile label="Average daily rate" value={inr(k.adr)} hint="Room revenue ÷ room nights" />
          <Tile label="GST collected" value={inr(k.gst)} hint={`${inrCompact(k.gst5)} at 5% · ${inrCompact(k.gst18)} at 18%`} />
          <Tile label="Average booking value" value={inr(k.avgValue)} hint={`${k.avgStay.toFixed(1)} nights on average`} />
          <Tile
            label="Cancellation rate"
            value={pct(k.cancelRate)}
            hint={`${num(k.cancelled)} cancelled · booked ${Math.round(k.avgLead)} days ahead on average`}
            bad={k.cancelRate > 0.15}
          />
        </div>
      </div>

      {current.length === 0 ? (
        <div className="card mt-6 p-10 text-center">
          <h2 className="text-xl font-bold">No bookings in this period yet</h2>
          <p className="mx-auto mt-2 max-w-md text-ink-muted">
            {scope === 'mine'
              ? 'Bookings for properties you host will appear here. Host a property, then make a test booking.'
              : 'Add a year of sample bookings to see how the insights work, or wait for real bookings to come in.'}
          </p>
          <div className="mt-5 flex justify-center gap-2">
            {scope === 'mine' ? (
              <Link to="/admin/properties/new" className="btn-primary">
                Host a property
              </Link>
            ) : (
              <button className="btn-primary" onClick={seed} disabled={busy}>
                <RefreshCw className="h-4 w-4" /> Add sample bookings
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          <Panel
            title="Revenue over time"
            sub={range === '30d' ? 'Per day' : range === '90d' ? 'Per week' : 'Per month'}
            className="mt-6"
          >
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: 4 }} barCategoryGap="22%">
                  <CartesianGrid vertical={false} stroke="#ECEEF4" />
                  <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={{ stroke: '#D6DAE6' }} interval="preserveStartEnd" minTickGap={12} />
                  <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={(v: number) => inrCompact(v)} width={64} />
                  <Tooltip cursor={{ fill: 'rgba(27,37,89,0.06)' }} content={<MoneyTooltip />} />
                  <Legend verticalAlign="top" align="right" height={28} iconType="square" wrapperStyle={{ fontSize: 13, color: '#3A3F5C' }} />
                  <Bar dataKey="net" name="Room revenue" stackId="a" fill={NET} stroke="#fff" strokeWidth={1} />
                  <Bar dataKey="gst" name="GST" stackId="a" fill={GST} stroke="#fff" strokeWidth={1} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          <div className="mt-6 grid gap-6 xl:grid-cols-2">
            <Panel title="Room revenue by stay type">
              <HBar data={types} />
            </Panel>
            <Panel title="Top destinations">
              <HBar data={cities} />
            </Panel>
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_1fr]">
            <Panel title="Top properties">
              <div className="-mx-5 overflow-x-auto">
                <table className="w-full min-w-[520px] text-sm">
                  <thead className="text-left text-ink-muted">
                    <tr className="border-b border-line">
                      <th className="px-5 py-2 font-semibold">Property</th>
                      <th className="px-3 py-2 text-right font-semibold">Bookings</th>
                      <th className="px-3 py-2 text-right font-semibold">Room nights</th>
                      <th className="px-3 py-2 text-right font-semibold">ADR</th>
                      <th className="px-5 py-2 text-right font-semibold">Revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {props.map((r) => (
                      <tr key={r.key} className="border-b border-line last:border-0">
                        <td className="px-5 py-2.5">
                          <Link to={`/stay/${encodeURIComponent(r.key)}`} className="font-semibold hover:text-neel">
                            {r.b.hotelName}
                          </Link>
                          <p className="text-xs text-ink-muted">
                            {r.b.hotelType} · {r.b.hotelCity}
                          </p>
                        </td>
                        <td className="tnum px-3 py-2.5 text-right">{num(r.bookings)}</td>
                        <td className="tnum px-3 py-2.5 text-right">{num(r.roomNights)}</td>
                        <td className="tnum px-3 py-2.5 text-right">{inr(r.net / Math.max(1, r.roomNights))}</td>
                        <td className="tnum px-5 py-2.5 text-right font-bold">{inr(r.net)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
            <Panel
              title="Latest bookings"
              action={
                <Link to="/admin/bookings" className="text-sm font-semibold text-neel hover:underline">
                  View all
                </Link>
              }
            >
              <ul className="divide-y divide-line">
                {recent.map((b) => (
                  <li key={b.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{b.hotelName}</p>
                      <p className="truncate text-xs text-ink-muted">
                        {b.guestName} · {dateShort(b.checkIn)} · {b.nights}n
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className={`tnum font-bold ${b.status === 'cancelled' ? 'text-ink-faint line-through' : ''}`}>{inr(b.total)}</p>
                      <StatusPill status={b.status} />
                    </div>
                  </li>
                ))}
              </ul>
              <div className="mt-4 border-t border-line pt-4">
                <p className="mb-2 text-sm font-semibold">How guests paid</p>
                {(
                  [
                    ['upi', 'UPI'],
                    ['card', 'Card'],
                    ['pay_at_hotel', 'Pay at property'],
                  ] as const
                ).map(([m, label]) => {
                  const share = k.bookings ? k.payMix[m] / k.bookings : 0;
                  return (
                    <div key={m} className="mb-2 flex items-center gap-3 text-sm">
                      <span className="w-28 shrink-0 text-ink-soft">{label}</span>
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-neel-50">
                        <span className="block h-full rounded-full" style={{ width: `${share * 100}%`, background: NET }} />
                      </span>
                      <span className="tnum w-12 text-right font-semibold">{pct(share, 0)}</span>
                    </div>
                  );
                })}
              </div>
            </Panel>
          </div>
        </>
      )}

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-line bg-white p-4 text-sm">
        <p className="text-ink-muted">
          {samples
            ? `${num(samples)} sample bookings are included so the charts have data${isDemo ? ' (demo mode)' : ''}. They’re marked as samples and never shown to guests.`
            : 'No sample bookings. Everything above comes from real bookings.'}
        </p>
        <div className="flex gap-2">
          {samples > 0 && (
            <button className="btn-danger py-2 text-sm" onClick={clear} disabled={busy}>
              <Trash2 className="h-4 w-4" /> Remove sample data
            </button>
          )}
          {samples === 0 && (
            <button className="btn-ghost py-2 text-sm" onClick={seed} disabled={busy}>
              <RefreshCw className="h-4 w-4" /> Add sample bookings
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Panel({ title, sub, action, children, className = '' }: { title: string; sub?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card p-5 ${className}`}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">{title}</h2>
          {sub && <p className="text-sm text-ink-muted">{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Delta({ value, dark = false }: { value: number | null; dark?: boolean }) {
  if (value == null || !isFinite(value)) return <p className={`mt-2 text-sm ${dark ? 'text-neel-300' : 'text-ink-faint'}`}>No earlier period to compare</p>;
  const up = value >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <p className={`mt-2 inline-flex items-center gap-1 text-sm font-semibold ${dark ? (up ? 'text-peacock-100' : 'text-marigold-200') : up ? 'text-peacock' : 'text-sindoor'}`}>
      <Icon className="h-4 w-4" />
      {up ? '+' : '−'}
      {Math.abs(value * 100).toFixed(1)}% vs previous period
    </p>
  );
}

function Tile({ label, value, hint, delta, bad }: { label: string; value: string; hint?: string; delta?: number | null; bad?: boolean }) {
  return (
    <div className="card p-4">
      <p className="text-sm font-semibold text-ink-muted">{label}</p>
      <p className={`tnum mt-1 text-2xl font-extrabold ${bad ? 'text-sindoor' : ''}`}>{value}</p>
      {delta !== undefined && <Delta value={delta} />}
      {hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
    </div>
  );
}

function StatusPill({ status }: { status: Booking['status'] }) {
  const cls =
    status === 'confirmed' ? 'bg-peacock-50 text-peacock' : status === 'completed' ? 'bg-neel-50 text-neel' : 'bg-sindoor-50 text-sindoor';
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold capitalize ${cls}`}>{status}</span>;
}
export { StatusPill };

interface TipProps {
  active?: boolean;
  label?: string;
  payload?: { name: string; value: number; color?: string; payload?: { bookings?: number } }[];
}
function MoneyTooltip({ active, label, payload }: TipProps) {
  if (!active || !payload?.length) return null;
  const total = payload.reduce((s, p) => s + (p.value || 0), 0);
  return (
    <div className="rounded-xl border border-line bg-white px-3 py-2 text-sm shadow-pop">
      <p className="font-bold">{label}</p>
      {payload.map((p) => (
        <p key={p.name} className="flex items-center justify-between gap-6">
          <span className="flex items-center gap-1.5 text-ink-soft">
            <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} /> {p.name}
          </span>
          <span className="tnum font-semibold">{inr(p.value)}</span>
        </p>
      ))}
      {payload.length > 1 && (
        <p className="mt-1 flex justify-between gap-6 border-t border-line pt-1">
          <span className="text-ink-soft">Total</span>
          <span className="tnum font-bold">{inr(total)}</span>
        </p>
      )}
      {payload[0]?.payload?.bookings != null && <p className="mt-1 text-xs text-ink-muted">{payload[0].payload.bookings} bookings</p>}
    </div>
  );
}

function HBar({ data }: { data: { name: string; net: number; bookings: number }[] }) {
  if (!data.length) return <p className="py-8 text-center text-ink-muted">No data</p>;
  return (
    <div style={{ height: Math.max(160, data.length * 38) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 56, bottom: 0, left: 0 }} barCategoryGap="28%">
          <CartesianGrid horizontal={false} stroke="#ECEEF4" />
          <XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} tickFormatter={(v: number) => inrCompact(v)} />
          <YAxis type="category" dataKey="name" tick={{ ...AXIS, fill: '#3A3F5C' }} tickLine={false} axisLine={false} width={110} />
          <Tooltip cursor={{ fill: 'rgba(27,37,89,0.06)' }} content={<MoneyTooltip />} />
          <Bar
            dataKey="net"
            name="Room revenue"
            fill={NET}
            radius={[0, 4, 4, 0]}
            label={{ position: 'right', formatter: (v: unknown) => inrCompact(Number(v)), fill: '#3A3F5C', fontSize: 12 }}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
