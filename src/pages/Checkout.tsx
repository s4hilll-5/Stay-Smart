import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Building2, CreditCard, Lock, ShieldCheck, Smartphone } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { useCatalog } from '../context/CatalogContext';
import { hotelDetails } from '../data/catalog';
import { api, friendlyError, isDemo } from '../services';
import { EmptyState, SmartImage, Spinner, Stars } from '../components/ui';
import { dateLong, inr, nightsBetween, todayISO } from '../lib/format';
import { quote } from '../lib/pricing';
import type { PaymentMethod } from '../types';

function luhn(num: string) {
  const d = num.replace(/\D/g, '');
  if (d.length < 12 || d.length > 19) return false;
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2 === 1) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 === 0;
}

export default function Checkout() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const { user } = useAuth();
  const { byId, hostedById, loading } = useCatalog();

  const summary = byId(id);
  const hotel = useMemo(() => (summary ? hotelDetails(summary, hostedById(id)) : null), [summary, hostedById, id]);
  const checkIn = params.get('checkIn') ?? '';
  const checkOut = params.get('checkOut') ?? '';
  const guests = Math.max(1, Number(params.get('guests')) || 1);
  const rooms = Math.max(1, Number(params.get('rooms')) || 1);
  const room = hotel?.rooms.find((r) => r.id === params.get('room')) ?? hotel?.rooms[0];
  const nights = nightsBetween(checkIn, checkOut);

  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(user?.email ?? '');
  const [requests, setRequests] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('upi');
  const [upi, setUpi] = useState('');
  const [card, setCard] = useState({ number: '', exp: '', cvv: '', name: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  if (!hotel || !room) {
    if (loading) return <Spinner label="Loading your booking" />;
    return (
      <div className="page py-16">
        <EmptyState title="We couldn’t find that stay" action={<Link to="/search" className="btn-dark">Search stays</Link>} />
      </div>
    );
  }
  if (!checkIn || nights < 1 || checkIn < todayISO()) {
    return (
      <div className="page py-16">
        <EmptyState
          title="Those dates need another look"
          body="Pick a check-in date from today onwards and at least one night."
          action={
            <Link to={`/stay/${encodeURIComponent(hotel.id)}`} className="btn-dark">
              Choose dates
            </Link>
          }
        />
      </div>
    );
  }

  const q = quote(room.price, nights, rooms);

  const validate = () => {
    const e: Record<string, string> = {};
    if (name.trim().length < 2) e.name = 'Enter the lead guest’s full name, as on their ID.';
    const digits = phone.replace(/\D/g, '').replace(/^91/, '');
    if (!/^[6-9]\d{9}$/.test(digits)) e.phone = 'Enter a 10-digit Indian mobile number.';
    if (!/^\S+@\S+\.\S+$/.test(email)) e.email = 'Enter a valid email for the confirmation.';
    if (method === 'upi' && !/^[\w.-]{2,}@[a-zA-Z][a-zA-Z0-9.]{1,}$/.test(upi.trim())) e.upi = 'Enter a UPI ID like name@okhdfcbank.';
    if (method === 'card') {
      if (!luhn(card.number)) e.cardNumber = 'Check the card number.';
      const m = card.exp.match(/^(\d{2})\s*\/\s*(\d{2})$/);
      const now = new Date();
      if (!m || Number(m[1]) < 1 || Number(m[1]) > 12 || new Date(2000 + Number(m[2]), Number(m[1])) <= now) e.cardExp = 'Use MM/YY for a future month.';
      if (!/^\d{3,4}$/.test(card.cvv)) e.cardCvv = '3 or 4 digits.';
      if (card.name.trim().length < 2) e.cardName = 'Name as printed on the card.';
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const pay = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!user || !validate()) return;
    setBusy(true);
    try {
      const already = await api.bookedRooms(hotel.id, room.id, checkIn, checkOut);
      if (room.total - already < rooms) {
        toast.error('Those rooms were just booked by someone else. Pick another room or dates.');
        setBusy(false);
        return;
      }
      await new Promise((r) => setTimeout(r, 900)); // simulated payment gateway round trip
      const ref =
        method === 'pay_at_hotel'
          ? 'PAY-AT-HOTEL'
          : `pay_test_${Math.random().toString(36).slice(2, 10)}${method === 'card' ? `_${card.number.replace(/\D/g, '').slice(-4)}` : ''}`;
      const booking = await api.createBooking({
        userId: user.uid,
        userName: user.name,
        userEmail: email.trim(),
        hotelId: hotel.id,
        hotelName: hotel.name,
        hotelCity: hotel.city,
        hotelState: hotel.state,
        hotelType: hotel.type,
        hotelImage: hotel.photos[0]?.url ?? hotel.cover,
        hotelSource: hotel.source,
        ownerId: hotel.ownerId ?? null,
        roomId: room.id,
        roomName: room.name,
        checkIn,
        checkOut,
        nights,
        rooms,
        guests,
        pricePerNight: q.pricePerNight,
        subtotal: q.subtotal,
        gstRate: q.gstRate,
        gst: q.gst,
        total: q.total,
        paymentMethod: method,
        paymentRef: ref,
        guestName: name.trim(),
        guestPhone: '+91 ' + phone.replace(/\D/g, '').replace(/^91/, ''),
        specialRequests: requests.trim() || undefined,
      });
      toast.success('Booking confirmed');
      nav(`/booking/${booking.id}`, { replace: true });
    } catch (err) {
      toast.error(friendlyError(err));
      setBusy(false);
    }
  };

  const Err = ({ k }: { k: string }) => (errors[k] ? <p className="mt-1 text-sm text-sindoor">{errors[k]}</p> : null);

  return (
    <div className="page pb-10 pt-8">
      <h1 className="text-3xl font-extrabold tracking-tight">Confirm and pay</h1>
      <p className="mt-1 text-ink-muted">Your room is held while you finish this page.</p>

      <form onSubmit={pay} className="mt-8 grid gap-8 lg:grid-cols-[1fr_400px]" noValidate>
        <div className="space-y-6">
          <section className="card p-5 sm:p-6">
            <h2 className="text-xl font-bold">1. Lead guest</h2>
            <p className="mt-1 text-sm text-ink-muted">The property will check this name against a government photo ID.</p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="label" htmlFor="g-name">
                  Full name
                </label>
                <input id="g-name" className="field" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
                <Err k="name" />
              </div>
              <div>
                <label className="label" htmlFor="g-phone">
                  Mobile number
                </label>
                <div className="flex">
                  <span className="grid place-items-center rounded-l-[10px] border border-r-0 border-line bg-paper px-3 text-sm font-semibold">+91</span>
                  <input
                    id="g-phone"
                    inputMode="numeric"
                    className="field rounded-l-none"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="98765 43210"
                    autoComplete="tel-national"
                  />
                </div>
                <Err k="phone" />
              </div>
              <div>
                <label className="label" htmlFor="g-email">
                  Email for confirmation
                </label>
                <input id="g-email" type="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
                <Err k="email" />
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="g-req">
                  Requests for the property (optional)
                </label>
                <textarea
                  id="g-req"
                  rows={3}
                  className="field"
                  value={requests}
                  onChange={(e) => setRequests(e.target.value)}
                  placeholder="Early check-in, ground-floor room, Jain food…"
                  maxLength={400}
                />
              </div>
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="text-xl font-bold">2. Payment</h2>
            <div className="mt-4 grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Payment method">
              {(
                [
                  ['upi', 'UPI', <Smartphone key="u" className="h-5 w-5" />],
                  ['card', 'Debit / credit card', <CreditCard key="c" className="h-5 w-5" />],
                  ['pay_at_hotel', 'Pay at property', <Building2 key="p" className="h-5 w-5" />],
                ] as const
              ).map(([v, label, icon]) => (
                <button
                  type="button"
                  key={v}
                  role="radio"
                  aria-checked={method === v}
                  onClick={() => setMethod(v)}
                  className={`flex items-center gap-2 rounded-xl border p-3 text-left font-semibold ${
                    method === v ? 'border-neel bg-neel-50 text-neel ring-2 ring-neel-100' : 'border-line hover:border-neel-300'
                  }`}
                >
                  {icon}
                  {label}
                </button>
              ))}
            </div>

            {method === 'upi' && (
              <div className="mt-5">
                <label className="label" htmlFor="upi">
                  UPI ID
                </label>
                <input id="upi" className="field" value={upi} onChange={(e) => setUpi(e.target.value)} placeholder="yourname@okicici" autoComplete="off" />
                <Err k="upi" />
                <p className="mt-2 text-sm text-ink-muted">You’d approve the request in your UPI app (GPay, PhonePe, Paytm, BHIM).</p>
              </div>
            )}
            {method === 'card' && (
              <div className="mt-5 grid gap-4 sm:grid-cols-4">
                <div className="sm:col-span-4">
                  <label className="label" htmlFor="cn">
                    Card number
                  </label>
                  <input
                    id="cn"
                    inputMode="numeric"
                    className="field tnum"
                    value={card.number}
                    onChange={(e) => setCard({ ...card, number: e.target.value.replace(/[^\d ]/g, '').slice(0, 23) })}
                    placeholder="4111 1111 1111 1111"
                    autoComplete="off"
                  />
                  <Err k="cardNumber" />
                </div>
                <div className="sm:col-span-2">
                  <label className="label" htmlFor="cname">
                    Name on card
                  </label>
                  <input id="cname" className="field" value={card.name} onChange={(e) => setCard({ ...card, name: e.target.value })} autoComplete="off" />
                  <Err k="cardName" />
                </div>
                <div>
                  <label className="label" htmlFor="cexp">
                    Expiry
                  </label>
                  <input id="cexp" className="field tnum" value={card.exp} onChange={(e) => setCard({ ...card, exp: e.target.value.slice(0, 5) })} placeholder="MM/YY" autoComplete="off" />
                  <Err k="cardExp" />
                </div>
                <div>
                  <label className="label" htmlFor="ccvv">
                    CVV
                  </label>
                  <input
                    id="ccvv"
                    type="password"
                    inputMode="numeric"
                    className="field tnum"
                    value={card.cvv}
                    onChange={(e) => setCard({ ...card, cvv: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                    autoComplete="off"
                  />
                  <Err k="cardCvv" />
                </div>
              </div>
            )}
            {method === 'pay_at_hotel' && (
              <p className="mt-5 rounded-xl bg-paper p-4 text-sm text-ink-soft">
                Your room is confirmed now and you pay {inr(q.total)} at check-in by cash, card or UPI.
              </p>
            )}

            <p className="mt-5 flex items-start gap-2 rounded-xl bg-marigold-50 p-3 text-sm text-marigold-700">
              <Lock className="mt-0.5 h-4 w-4 shrink-0" />
              Test payments only{isDemo ? ' (demo mode)' : ''}: no money is charged and card details are never stored or sent. Connect Razorpay or
              Stripe through a Cloud Function before taking real payments.
            </p>
          </section>
        </div>

        <aside>
          <div className="sticky top-24 overflow-hidden rounded-2xl border border-line bg-white shadow-lift">
            <div className="flex gap-4 p-5">
              <SmartImage src={hotel.photos[0]?.url ?? hotel.cover} alt="" className="h-24 w-24 shrink-0 rounded-xl" />
              <div className="min-w-0">
                <Stars n={hotel.stars} />
                <p className="font-bold leading-snug">{hotel.name}</p>
                <p className="text-sm text-ink-muted">
                  {hotel.city}, {hotel.state}
                </p>
              </div>
            </div>
            <div className="perf-x h-[2px]" aria-hidden />
            <dl className="space-y-2 p-5 text-[15px]">
              <Row k="Check-in" v={`${dateLong(checkIn)} · ${hotel.checkInTime}`} />
              <Row k="Check-out" v={`${dateLong(checkOut)} · ${hotel.checkOutTime}`} />
              <Row k="Room" v={`${rooms} × ${room.name}`} />
              <Row k="Guests" v={String(guests)} />
            </dl>
            <div className="perf-x h-[2px]" aria-hidden />
            <dl className="space-y-2 p-5 text-[15px]">
              <Row k={`${inr(q.pricePerNight)} × ${nights} night${nights > 1 ? 's' : ''} × ${rooms}`} v={inr(q.subtotal)} />
              <Row k={`GST (${q.gstRate}%${q.gstRate === 5 ? ', tariff up to ₹7,500' : ', tariff above ₹7,500'})`} v={inr(q.gst)} />
              <div className="flex justify-between border-t border-line pt-3 text-lg">
                <dt className="font-bold">{method === 'pay_at_hotel' ? 'Pay at property' : 'Pay now'}</dt>
                <dd className="tnum font-extrabold">{inr(q.total)}</dd>
              </div>
            </dl>
            <div className="px-5 pb-5">
              <button className="btn-primary w-full py-3.5 text-base" disabled={busy}>
                <ShieldCheck className="h-5 w-5" />
                {busy ? 'Confirming…' : method === 'pay_at_hotel' ? 'Confirm booking' : `Pay ${inr(q.total)}`}
              </button>
              <p className="mt-2 text-center text-xs text-ink-muted">
                {room.refundable ? 'Free cancellation until 24–48 hours before check-in.' : 'This rate is non-refundable.'}
              </p>
            </div>
          </div>
        </aside>
      </form>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-ink-soft">{k}</dt>
      <dd className="tnum text-right font-semibold">{v}</dd>
    </div>
  );
}
