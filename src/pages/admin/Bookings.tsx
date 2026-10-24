import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, friendlyError } from '../../services';
import { Spinner } from '../../components/ui';
import { StatusPill } from './Dashboard';
import { dateShort, dateTime, inr, num } from '../../lib/format';
import type { Booking, BookingStatus } from '../../types';

const PAGE = 40;

export default function AdminBookings() {
  const [all, setAll] = useState<Booking[] | null>(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'all' | BookingStatus>('all');
  const [hideSamples, setHideSamples] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<Booking | null>(null);

  const load = () =>
    api
      .listAllBookings()
      .then((l) => setAll(l.sort((a, b) => b.createdAt - a.createdAt)))
      .catch((e) => {
        toast.error(friendlyError(e));
        setAll([]);
      });
  useEffect(() => {
    load();
  }, []);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (all ?? []).filter(
      (b) =>
        (status === 'all' || b.status === status) &&
        (!hideSamples || !b.isSample) &&
        (!s || `${b.id} ${b.guestName} ${b.userEmail} ${b.hotelName} ${b.hotelCity}`.toLowerCase().includes(s)),
    );
  }, [all, q, status, hideSamples]);

  if (!all) return <Spinner label="Loading bookings" />;

  const setStatusFor = async (b: Booking, s: BookingStatus) => {
    try {
      await api.setBookingStatus(b, s);
      toast.success(s === 'cancelled' ? `Booking ${b.id} cancelled` : `Booking ${b.id} marked ${s}`);
      setOpen(null);
      load();
    } catch (e) {
      toast.error(friendlyError(e));
    }
  };

  return (
    <div className="px-4 py-6 sm:px-8">
      <h1 className="text-3xl font-extrabold tracking-tight">Bookings</h1>
      <p className="text-ink-muted">{num(all.length)} bookings across all stays</p>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <input
            className="field pl-9"
            placeholder="Booking ID, guest, email or stay"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setShown(PAGE);
            }}
            aria-label="Search bookings"
          />
        </div>
        {(['all', 'confirmed', 'completed', 'cancelled'] as const).map((s) => (
          <button key={s} className={`chip capitalize ${status === s ? 'chip-on' : ''}`} onClick={() => setStatus(s)}>
            {s === 'all' ? 'All' : s}
          </button>
        ))}
        <label className="ml-1 flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-neel" checked={hideSamples} onChange={(e) => setHideSamples(e.target.checked)} /> Hide sample bookings
        </label>
      </div>

      <div className="card mt-5 overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="text-left text-ink-muted">
            <tr className="border-b border-line">
              <th className="px-4 py-3 font-semibold">Booking</th>
              <th className="px-3 py-3 font-semibold">Guest</th>
              <th className="px-3 py-3 font-semibold">Stay</th>
              <th className="px-3 py-3 font-semibold">Dates</th>
              <th className="px-3 py-3 text-right font-semibold">Total</th>
              <th className="px-3 py-3 font-semibold">Status</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map((b) => (
              <tr key={b.id} className="border-b border-line last:border-0 hover:bg-paper">
                <td className="px-4 py-3">
                  <p className="tnum font-bold tracking-wide">{b.id}</p>
                  <p className="text-xs text-ink-muted">
                    {dateTime(b.createdAt)}
                    {b.isSample ? ' · sample' : ''}
                  </p>
                </td>
                <td className="px-3 py-3">
                  <p className="font-semibold">{b.guestName}</p>
                  <p className="text-xs text-ink-muted">{b.userEmail}</p>
                </td>
                <td className="px-3 py-3">
                  <Link to={`/stay/${encodeURIComponent(b.hotelId)}`} className="font-semibold hover:text-neel">
                    {b.hotelName}
                  </Link>
                  <p className="text-xs text-ink-muted">
                    {b.rooms} × {b.roomName} · {b.hotelCity}
                  </p>
                </td>
                <td className="px-3 py-3 whitespace-nowrap">
                  {dateShort(b.checkIn)} – {dateShort(b.checkOut)}
                  <p className="text-xs text-ink-muted">
                    {b.nights} night{b.nights > 1 ? 's' : ''} · {b.guests} guest{b.guests > 1 ? 's' : ''}
                  </p>
                </td>
                <td className="tnum px-3 py-3 text-right font-bold">
                  {inr(b.total)}
                  <p className="text-xs font-normal text-ink-muted">GST {inr(b.gst)}</p>
                </td>
                <td className="px-3 py-3">
                  <StatusPill status={b.status} />
                </td>
                <td className="px-4 py-3 text-right">
                  <button className="btn-ghost py-1.5 text-sm" onClick={() => setOpen(b)}>
                    Manage
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="p-10 text-center text-ink-muted">No bookings match. Clear the search or pick another status.</p>}
      </div>
      {rows.length > shown && (
        <div className="mt-5 text-center">
          <button className="btn-dark" onClick={() => setShown((s) => s + PAGE)}>
            Show more ({num(rows.length - shown)} left)
          </button>
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-[1400] grid place-items-center p-4" role="dialog" aria-modal="true" aria-labelledby="mb-title">
          <div className="absolute inset-0 bg-neel-950/50" onClick={() => setOpen(null)} />
          <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-lift">
            <h2 id="mb-title" className="text-xl font-bold">
              Booking {open.id}
            </h2>
            <p className="mt-1 text-ink-muted">
              {open.guestName} · {open.hotelName} · {dateShort(open.checkIn)} – {dateShort(open.checkOut)}
            </p>
            <dl className="mt-4 space-y-1 text-sm">
              <div className="flex justify-between">
                <dt className="text-ink-soft">Phone</dt>
                <dd>{open.guestPhone}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-soft">Payment</dt>
                <dd className="capitalize">
                  {open.paymentMethod.replace(/_/g, ' ')} · {open.paymentStatus.replace(/_/g, ' ')}
                </dd>
              </div>
              {open.specialRequests && (
                <div>
                  <dt className="text-ink-soft">Requests</dt>
                  <dd className="mt-0.5 rounded-lg bg-paper p-2">{open.specialRequests}</dd>
                </div>
              )}
            </dl>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button className="btn-ghost" onClick={() => setOpen(null)}>
                Close
              </button>
              {open.status === 'confirmed' && (
                <>
                  <button className="btn-dark" onClick={() => setStatusFor(open, 'completed')}>
                    Mark checked out
                  </button>
                  <button className="btn btn-danger" onClick={() => setStatusFor(open, 'cancelled')}>
                    Cancel booking
                  </button>
                </>
              )}
              {open.status === 'cancelled' && (
                <button className="btn-dark" onClick={() => setStatusFor(open, 'confirmed')}>
                  Restore booking
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
