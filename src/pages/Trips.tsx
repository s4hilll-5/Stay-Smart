import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CalendarDays, CheckCircle2, MapPin, Printer, Ticket, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { api, friendlyError } from '../services';
import { EmptyState, SmartImage, Spinner } from '../components/ui';
import { dateLong, dateShort, dateTime, inr, todayISO } from '../lib/format';
import type { Booking } from '../types';

const PAY_LABEL: Record<Booking['paymentMethod'], string> = { upi: 'UPI', card: 'Card', pay_at_hotel: 'Pay at property' };

function bookingPhase(b: Booking): 'upcoming' | 'past' | 'cancelled' {
  if (b.status === 'cancelled') return 'cancelled';
  if (b.status === 'completed' || b.checkOut <= todayISO()) return 'past';
  return 'upcoming';
}

/** Ticket-style booking ID, like a railway PNR. */
function Pnr({ id }: { id: string }) {
  return (
    <p className="tnum text-[28px] font-extrabold tracking-[0.12em] text-neel sm:text-[34px]">
      {id.slice(0, 2)}
      <span className="text-marigold-500">·</span>
      {id.slice(2, 6)}
      <span className="text-marigold-500">·</span>
      {id.slice(6)}
    </p>
  );
}

export function BookingConfirmed() {
  const { id = '' } = useParams();
  const [b, setB] = useState<Booking | null | undefined>(undefined);
  useEffect(() => {
    api
      .getBooking(id)
      .then(setB)
      .catch(() => setB(null));
  }, [id]);

  if (b === undefined) return <Spinner label="Loading your booking" />;
  if (!b)
    return (
      <div className="page py-16">
        <EmptyState title="Booking not found" body="Check the booking ID, or look in My trips." action={<Link to="/trips" className="btn-dark">My trips</Link>} />
      </div>
    );

  return (
    <div className="page max-w-3xl pb-10 pt-10">
      <div className="flex items-center gap-3 text-peacock">
        <CheckCircle2 className="h-8 w-8" />
        <h1 className="text-3xl font-extrabold tracking-tight text-peacock">
          {b.status === 'cancelled' ? 'This booking was cancelled' : 'You’re booked'}
        </h1>
      </div>
      <p className="mt-2 text-ink-muted">
        A confirmation has been recorded for {b.userEmail}. Show this booking ID and a photo ID at check-in.
      </p>

      <article className="relative mt-8 overflow-hidden rounded-3xl border border-line bg-white shadow-lift">
        {/* notches */}
        <span className="absolute -left-4 top-[148px] h-8 w-8 rounded-full border border-line bg-paper" aria-hidden />
        <span className="absolute -right-4 top-[148px] h-8 w-8 rounded-full border border-line bg-paper" aria-hidden />
        <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-ink-muted">Booking ID</p>
            <Pnr id={b.id} />
          </div>
          <span
            className={`self-start rounded-full px-3 py-1 text-sm font-bold sm:self-auto ${
              b.status === 'cancelled' ? 'bg-sindoor-50 text-sindoor' : 'bg-peacock-50 text-peacock'
            }`}
          >
            {b.status === 'cancelled' ? 'Cancelled' : b.paymentStatus === 'pay_at_hotel' ? 'Confirmed · pay at property' : 'Confirmed · paid'}
          </span>
        </div>
        <div className="perf-x mx-6 h-[2px]" aria-hidden />
        <div className="grid gap-6 p-6 sm:grid-cols-[160px_1fr]">
          <SmartImage src={b.hotelImage} alt="" className="h-36 w-full rounded-xl sm:h-full" />
          <div>
            <Link to={`/stay/${encodeURIComponent(b.hotelId)}`} className="text-xl font-bold hover:text-neel">
              {b.hotelName}
            </Link>
            <p className="flex items-center gap-1 text-sm text-ink-muted">
              <MapPin className="h-3.5 w-3.5" /> {b.hotelCity}, {b.hotelState}
            </p>
            <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-ink-muted">Check-in</dt>
                <dd className="font-semibold">{dateLong(b.checkIn)}</dd>
              </div>
              <div>
                <dt className="text-ink-muted">Check-out</dt>
                <dd className="font-semibold">{dateLong(b.checkOut)}</dd>
              </div>
              <div>
                <dt className="text-ink-muted">Room</dt>
                <dd className="font-semibold">
                  {b.rooms} × {b.roomName}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Lead guest</dt>
                <dd className="font-semibold">
                  {b.guestName} · {b.guests} guest{b.guests > 1 ? 's' : ''}
                </dd>
              </div>
            </dl>
          </div>
        </div>
        <div className="perf-x mx-6 h-[2px]" aria-hidden />
        <dl className="grid gap-2 p-6 text-[15px] sm:grid-cols-2 sm:gap-x-10">
          <div className="flex justify-between">
            <dt className="text-ink-soft">
              Room charges ({b.nights} night{b.nights > 1 ? 's' : ''})
            </dt>
            <dd className="tnum font-semibold">{inr(b.subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-ink-soft">GST {b.gstRate}%</dt>
            <dd className="tnum font-semibold">{inr(b.gst)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-ink-soft">Payment</dt>
            <dd className="font-semibold">{PAY_LABEL[b.paymentMethod]}</dd>
          </div>
          <div className="flex justify-between text-lg">
            <dt className="font-bold">Total</dt>
            <dd className="tnum font-extrabold">{inr(b.total)}</dd>
          </div>
        </dl>
      </article>

      <div className="mt-6 flex flex-wrap gap-3 print:hidden">
        <Link to="/trips" className="btn-dark">
          <Ticket className="h-4 w-4" /> My trips
        </Link>
        <button className="btn-ghost" onClick={() => window.print()}>
          <Printer className="h-4 w-4" /> Print or save as PDF
        </button>
        <Link to="/search" className="btn-ghost">
          Book another stay
        </Link>
      </div>
    </div>
  );
}

export function MyTrips() {
  const { user } = useAuth();
  const [list, setList] = useState<Booking[] | null>(null);
  const [tab, setTab] = useState<'upcoming' | 'past' | 'cancelled'>('upcoming');
  const [confirming, setConfirming] = useState<Booking | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => {
    if (!user) return;
    api
      .listMyBookings(user.uid)
      .then((l) => setList(l.sort((a, b) => (a.checkIn < b.checkIn ? -1 : 1))))
      .catch((e) => {
        toast.error(friendlyError(e));
        setList([]);
      });
  };
  useEffect(load, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  const groups = useMemo(() => {
    const g = { upcoming: [] as Booking[], past: [] as Booking[], cancelled: [] as Booking[] };
    for (const b of list ?? []) g[bookingPhase(b)].push(b);
    g.past.reverse();
    return g;
  }, [list]);

  if (!list) return <Spinner label="Loading your trips" />;

  const cancel = async () => {
    if (!confirming) return;
    setBusy(true);
    try {
      await api.cancelBooking(confirming);
      toast.success('Booking cancelled. Any payment will be refunded to the original method.');
      setConfirming(null);
      load();
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const shown = groups[tab];

  return (
    <div className="page max-w-4xl pb-10 pt-8">
      <h1 className="text-3xl font-extrabold tracking-tight">My trips</h1>
      <div className="mt-6 flex gap-2" role="tablist">
        {(['upcoming', 'past', 'cancelled'] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={`chip ${tab === t ? 'chip-on' : ''}`} onClick={() => setTab(t)}>
            {t === 'upcoming' ? 'Upcoming' : t === 'past' ? 'Past' : 'Cancelled'} · {groups[t].length}
          </button>
        ))}
      </div>

      <div className="mt-6 space-y-4">
        {shown.length === 0 && (
          <EmptyState
            title={tab === 'upcoming' ? 'No trips planned yet' : tab === 'past' ? 'No past stays yet' : 'Nothing cancelled'}
            body={tab === 'upcoming' ? 'Find a place to stay and it will show up here.' : undefined}
            action={
              tab === 'upcoming' ? (
                <Link to="/search" className="btn-primary">
                  Find a stay
                </Link>
              ) : undefined
            }
          />
        )}
        {shown.map((b) => (
          <article key={b.id} className="card grid overflow-hidden sm:grid-cols-[200px_1fr]">
            <SmartImage src={b.hotelImage} alt="" className="h-40 w-full sm:h-full" />
            <div className="flex flex-col gap-3 p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <Link to={`/stay/${encodeURIComponent(b.hotelId)}`} className="text-lg font-bold hover:text-neel">
                    {b.hotelName}
                  </Link>
                  <p className="text-sm text-ink-muted">
                    {b.hotelCity}, {b.hotelState}
                  </p>
                </div>
                <Link to={`/booking/${b.id}`} className="tnum text-sm font-bold tracking-wider text-neel hover:underline">
                  {b.id}
                </Link>
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-soft">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="h-4 w-4" /> {dateShort(b.checkIn)} – {dateShort(b.checkOut)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-4 w-4" /> {b.guests} guest{b.guests > 1 ? 's' : ''} · {b.rooms} × {b.roomName}
                </span>
              </div>
              <div className="mt-auto flex flex-wrap items-center justify-between gap-3">
                <p>
                  <span className="tnum font-extrabold">{inr(b.total)}</span>{' '}
                  <span className="text-sm text-ink-muted">
                    incl. GST ·{' '}
                    {b.status === 'cancelled'
                      ? b.paymentStatus === 'refunded'
                        ? 'refunded'
                        : 'cancelled'
                      : b.paymentStatus === 'pay_at_hotel'
                        ? 'pay at property'
                        : 'paid'}
                  </span>
                </p>
                {bookingPhase(b) === 'upcoming' && (
                  <button className="btn-danger py-2 text-sm" onClick={() => setConfirming(b)}>
                    Cancel booking
                  </button>
                )}
                {b.status === 'cancelled' && b.cancelledAt && <p className="text-sm text-ink-muted">Cancelled {dateTime(b.cancelledAt)}</p>}
              </div>
            </div>
          </article>
        ))}
      </div>

      {confirming && (
        <div className="fixed inset-0 z-[1400] grid place-items-center p-4" role="dialog" aria-modal="true" aria-labelledby="cancel-title">
          <div className="absolute inset-0 bg-neel-950/50" onClick={() => !busy && setConfirming(null)} />
          <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-lift">
            <h2 id="cancel-title" className="text-xl font-bold">
              Cancel your stay at {confirming.hotelName}?
            </h2>
            <p className="mt-2 text-ink-muted">
              {dateShort(confirming.checkIn)} – {dateShort(confirming.checkOut)} · {inr(confirming.total)}. The room is released straight away and
              this can’t be undone.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button className="btn-ghost" onClick={() => setConfirming(null)} disabled={busy}>
                Keep booking
              </button>
              <button className="btn btn-danger" onClick={cancel} disabled={busy}>
                {busy ? 'Cancelling…' : 'Cancel booking'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
