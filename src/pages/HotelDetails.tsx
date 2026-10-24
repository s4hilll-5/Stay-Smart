import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  BadgeCheck,
  BedDouble,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  ExternalLink,
  Images,
  Map as MapIcon,
  MapPin,
  Navigation,
  Ruler,
  Share2,
  Users,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useCatalog } from '../context/CatalogContext';
import { useAuth } from '../context/AuthContext';
import { hotelDetails } from '../data/catalog';
import { api } from '../services';
import { HotelCard } from '../components/HotelCards';
import { EmptyState, RatingBadge, SmartImage, Spinner, Stars, TypeBadge } from '../components/ui';
import { addDays, inr, nightsBetween, todayISO, dateShort } from '../lib/format';
import { quote } from '../lib/pricing';
import { distanceKm } from '../lib/geo';
import type { Hotel, Room } from '../types';

const MiniMap = lazy(() => import('../components/MiniMap'));

/** Grid placement so 1–5 photos always fill the 4×2 gallery. */
function galleryCell(i: number, n: number): string {
  if (i === 0) return n === 1 ? 'sm:col-span-4 sm:row-span-2' : 'sm:col-span-2 sm:row-span-2';
  const base = 'hidden sm:block';
  if (n === 2) return `${base} sm:col-span-2 sm:row-span-2`;
  if (n === 3) return `${base} sm:col-span-2`;
  if (n === 4 && i === 1) return `${base} sm:col-span-2`;
  return base;
}

export default function HotelDetails() {
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const { byId, hostedById, hotels, loading } = useCatalog();
  const { user } = useAuth();
  const [extraHosted, setExtraHosted] = useState<Hotel | null | undefined>(undefined);

  const summary = byId(id);
  useEffect(() => {
    if (!summary && !loading && id.startsWith('h-')) {
      api.getHostedHotel(id).then(setExtraHosted).catch(() => setExtraHosted(null));
    }
  }, [summary, loading, id]);

  const hotel = useMemo<Hotel | null>(() => {
    if (summary) return hotelDetails(summary, hostedById(id));
    if (extraHosted) return extraHosted;
    return null;
  }, [summary, extraHosted, hostedById, id]);

  const today = todayISO();
  const checkIn = params.get('checkIn') && params.get('checkIn')! >= today ? params.get('checkIn')! : addDays(today, 7);
  const checkOutRaw = params.get('checkOut') ?? addDays(checkIn, 2);
  const checkOut = checkOutRaw > checkIn ? checkOutRaw : addDays(checkIn, 1);
  const guests = Math.max(1, Number(params.get('guests')) || 2);
  const rooms = Math.max(1, Number(params.get('rooms')) || 1);
  const nights = nightsBetween(checkIn, checkOut);
  const [roomId, setRoomId] = useState<string | null>(params.get('room'));
  const [booked, setBooked] = useState<Record<string, number>>({});
  const [lightbox, setLightbox] = useState<number | null>(null);

  useEffect(() => {
    if (!hotel) return;
    let alive = true;
    Promise.all(hotel.rooms.map((r) => api.bookedRooms(hotel.id, r.id, checkIn, checkOut).then((n) => [r.id, n] as const)))
      .then((pairs) => alive && setBooked(Object.fromEntries(pairs)))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [hotel, checkIn, checkOut]);

  const nearby = useMemo(() => {
    if (!hotel) return [];
    return hotels
      .filter((h) => h.id !== hotel.id && Math.abs(h.lat - hotel.lat) < 0.2 && Math.abs(h.lng - hotel.lng) < 0.2)
      .map((h) => ({ h, d: distanceKm(h, hotel) }))
      .filter((x) => x.d < 15)
      .sort((a, b) => b.h.rating * 3 - b.d * 0.2 - (a.h.rating * 3 - a.d * 0.2))
      .slice(0, 4);
  }, [hotels, hotel]);

  if (!hotel) {
    if (loading || extraHosted === undefined) return <Spinner label="Loading stay" />;
    return (
      <div className="page py-16">
        <EmptyState
          title="This stay isn’t listed any more"
          body="It may have been removed by the host. Search nearby instead."
          action={
            <Link to="/search" className="btn-dark">
              Search stays
            </Link>
          }
        />
      </div>
    );
  }

  const selected: Room = hotel.rooms.find((r) => r.id === roomId) ?? hotel.rooms[0];
  const left = (r: Room) => Math.max(0, r.total - (booked[r.id] ?? 0));
  const q = quote(selected.price, nights, rooms);
  const tooMany = guests > selected.capacity * rooms;
  const soldOut = left(selected) < rooms;
  const allActual = hotel.photos.length > 0 && hotel.photos.every((p) => p.actual);
  const someActual = hotel.photos.some((p) => p.actual);

  const setParam = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    next.set(k, v);
    setParams(next, { replace: true });
  };

  const reserve = () => {
    const qs = new URLSearchParams({ room: selected.id, checkIn, checkOut, guests: String(guests), rooms: String(rooms) }).toString();
    const target = `/checkout/${encodeURIComponent(hotel.id)}?${qs}`;
    if (!user) {
      toast('Log in or create an account to finish booking.');
      nav(`/login?next=${encodeURIComponent(target)}`);
      return;
    }
    nav(target);
  };

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Link copied');
    } catch {
      toast.error('Copy the link from the address bar instead.');
    }
  };

  return (
    <div className="page pb-10 pt-6">
      <nav className="mb-4 flex items-center gap-1 text-sm text-ink-muted" aria-label="Breadcrumb">
        <Link to="/search" className="hover:text-neel">
          Stays
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <Link to={`/search?q=${encodeURIComponent(hotel.city)}`} className="hover:text-neel">
          {hotel.city}
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="truncate text-ink">{hotel.name}</span>
      </nav>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <TypeBadge type={hotel.type} />
            <Stars n={hotel.stars} />
            {hotel.source === 'featured' && <span className="rounded-full bg-neel px-2 py-0.5 text-xs font-bold text-white">Signature stay</span>}
            {hotel.source === 'hosted' && <span className="rounded-full bg-marigold px-2 py-0.5 text-xs font-bold text-ink">Hosted on Stay-Smart</span>}
          </div>
          <h1 className="text-[30px] font-extrabold leading-tight tracking-tight sm:text-[40px]">{hotel.name}</h1>
          <p className="mt-1 flex items-center gap-1.5 text-ink-muted">
            <MapPin className="h-4 w-4" /> {hotel.address}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <RatingBadge rating={hotel.rating} reviews={hotel.reviews} />
          <button className="btn-ghost" onClick={share}>
            <Share2 className="h-4 w-4" /> Share
          </button>
        </div>
      </header>

      {/* Gallery */}
      <div className="mt-5 grid h-[300px] gap-2 overflow-hidden rounded-2xl sm:h-[440px] sm:grid-cols-4 sm:grid-rows-2">
        {hotel.photos.slice(0, 5).map((p, i, arr) => (
          <button
            key={p.url + i}
            onClick={() => setLightbox(i)}
            className={`relative overflow-hidden ${galleryCell(i, arr.length)}`}
            aria-label={`Open photo ${i + 1}`}
          >
            <SmartImage src={p.url} alt={`${hotel.name} photo ${i + 1}`} className="h-full w-full transition duration-500 hover:scale-[1.03]" />
            {i === 0 && (
              <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold">
                <Images className="h-3.5 w-3.5" /> {hotel.photos.length} photos
              </span>
            )}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-ink-muted">
        {allActual
          ? 'Photos of this property from Wikimedia Commons. Credits are shown in the photo viewer.'
          : someActual
            ? 'The first photos show this property (Wikimedia Commons); the rest are representative room photos.'
            : hotel.source === 'hosted'
              ? 'Photos supplied by the host.'
              : 'Representative photos for this kind of stay. Ask the property for current room photos.'}
      </p>

      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-10">
          <section>
            <h2 className="text-2xl font-bold">About this stay</h2>
            <p className="mt-3 max-w-[68ch] text-[17px] leading-relaxed text-ink-soft">{hotel.description}</p>
            {hotel.highlights.length > 0 && (
              <ul className="mt-5 grid gap-2 sm:grid-cols-2">
                {hotel.highlights.map((x) => (
                  <li key={x} className="flex items-start gap-2">
                    <BadgeCheck className="mt-0.5 h-5 w-5 shrink-0 text-peacock" />
                    <span>{x}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section id="rooms">
            <h2 className="text-2xl font-bold">Choose your room</h2>
            <p className="mt-1 text-ink-muted">
              {dateShort(checkIn)} – {dateShort(checkOut)} · {nights} night{nights > 1 ? 's' : ''} · {guests} guest{guests > 1 ? 's' : ''}
            </p>
            <div className="mt-4 space-y-3">
              {hotel.rooms.map((r) => {
                const n = left(r);
                const on = r.id === selected.id;
                return (
                  <div
                    key={r.id}
                    className={`grid gap-4 rounded-2xl border bg-white p-4 sm:grid-cols-[1fr_auto] ${on ? 'border-neel ring-2 ring-neel-100' : 'border-line'}`}
                  >
                    <div>
                      <h3 className="text-lg font-bold">{r.name}</h3>
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-soft">
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="h-4 w-4" /> Sleeps {r.capacity}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <BedDouble className="h-4 w-4" /> {r.beds}
                        </span>
                        {r.size ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Ruler className="h-4 w-4" /> {r.size} sq ft
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-2 text-sm">
                        <span className={r.refundable ? 'font-semibold text-peacock' : 'text-ink-muted'}>
                          {r.refundable ? 'Free cancellation' : 'Non-refundable'}
                        </span>
                        {r.breakfast && (
                          <span className="inline-flex items-center gap-1 font-semibold text-peacock">
                            <Coffee className="h-4 w-4" /> Breakfast included
                          </span>
                        )}
                        {n <= 3 && n > 0 && <span className="font-semibold text-sindoor">Only {n} left for your dates</span>}
                        {n === 0 && <span className="font-semibold text-sindoor">Sold out for your dates</span>}
                      </div>
                    </div>
                    <div className="flex items-end justify-between gap-4 sm:flex-col sm:items-end">
                      <div className="sm:text-right">
                        <p className="tnum text-xl font-extrabold">{inr(r.price)}</p>
                        <p className="text-xs text-ink-muted">per night + GST</p>
                      </div>
                      <button
                        className={on ? 'btn-dark' : 'btn-ghost'}
                        disabled={n === 0}
                        onClick={() => {
                          setRoomId(r.id);
                          setParam('room', r.id);
                        }}
                      >
                        {on ? (
                          <>
                            <Check className="h-4 w-4" /> Selected
                          </>
                        ) : (
                          'Select'
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section>
            <h2 className="text-2xl font-bold">What this place offers</h2>
            <ul className="mt-4 grid grid-cols-1 gap-x-6 gap-y-2.5 sm:grid-cols-2 md:grid-cols-3">
              {hotel.amenities.map((a) => (
                <li key={a} className="flex items-center gap-2 text-ink-soft">
                  <Check className="h-4 w-4 shrink-0 text-peacock" /> {a}
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-bold">Location</h2>
            <p className="mt-1 text-ink-muted">{hotel.address}</p>
            <div className="mt-4 h-[300px] overflow-hidden rounded-2xl border border-line">
              <Suspense fallback={<Spinner label="Loading map" />}>
                <MiniMap lat={hotel.lat} lng={hotel.lng} />
              </Suspense>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <a
                className="btn-ghost"
                href={`https://www.google.com/maps/dir/?api=1&destination=${hotel.lat},${hotel.lng}`}
                target="_blank"
                rel="noreferrer"
              >
                <Navigation className="h-4 w-4" /> Directions
              </a>
              <Link className="btn-ghost" to={`/map?lat=${hotel.lat}&lng=${hotel.lng}&focus=${encodeURIComponent(hotel.id)}`}>
                <MapIcon className="h-4 w-4" /> Stays around here
              </Link>
              {hotel.osmUrl && (
                <a className="btn-ghost" href={hotel.osmUrl} target="_blank" rel="noreferrer">
                  <ExternalLink className="h-4 w-4" /> OpenStreetMap
                </a>
              )}
            </div>
          </section>

          <section>
            <h2 className="text-2xl font-bold">House rules</h2>
            <div className="mt-4 flex flex-wrap gap-6">
              <p className="flex items-center gap-2">
                <Clock className="h-5 w-5 text-neel" /> Check-in from <strong>{hotel.checkInTime}</strong>
              </p>
              <p className="flex items-center gap-2">
                <Clock className="h-5 w-5 text-neel" /> Check-out by <strong>{hotel.checkOutTime}</strong>
              </p>
            </div>
            <ul className="mt-4 list-disc space-y-1.5 pl-5 text-ink-soft">
              {hotel.policies.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </section>
        </div>

        {/* Booking card */}
        <aside>
          <div className="sticky top-24 rounded-2xl border border-line bg-white p-5 shadow-lift">
            <p className="text-sm text-ink-muted">{selected.name}</p>
            <p className="tnum text-3xl font-extrabold">
              {inr(selected.price)} <span className="text-base font-medium text-ink-muted">/ night</span>
            </p>
            <div className="mt-4 grid grid-cols-2 overflow-hidden rounded-xl border border-line">
              <label className="border-r border-line p-3">
                <span className="text-xs font-bold text-ink-muted">Check-in</span>
                <input
                  type="date"
                  min={today}
                  value={checkIn}
                  onChange={(e) => {
                    const next = new URLSearchParams(params);
                    next.set('checkIn', e.target.value);
                    if (checkOut <= e.target.value) next.set('checkOut', addDays(e.target.value, 1));
                    setParams(next, { replace: true });
                  }}
                  className="mt-0.5 w-full bg-transparent font-semibold outline-none"
                />
              </label>
              <label className="p-3">
                <span className="text-xs font-bold text-ink-muted">Check-out</span>
                <input
                  type="date"
                  min={addDays(checkIn, 1)}
                  max={addDays(checkIn, 30)}
                  value={checkOut}
                  onChange={(e) => setParam('checkOut', e.target.value)}
                  className="mt-0.5 w-full bg-transparent font-semibold outline-none"
                />
              </label>
              <label className="col-span-2 border-t border-line p-3">
                <span className="text-xs font-bold text-ink-muted">Guests and rooms</span>
                <div className="mt-1 flex gap-2">
                  <select className="field py-1.5" value={guests} onChange={(e) => setParam('guests', e.target.value)} aria-label="Guests">
                    {Array.from({ length: 16 }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>
                        {n} guest{n > 1 ? 's' : ''}
                      </option>
                    ))}
                  </select>
                  <select className="field py-1.5" value={rooms} onChange={(e) => setParam('rooms', e.target.value)} aria-label="Rooms">
                    {Array.from({ length: hotel.type === 'Villa' ? 1 : 6 }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>
                        {n} {hotel.type === 'Hostel' && selected.capacity === 1 ? 'bed' : 'room'}
                        {n > 1 ? 's' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </label>
            </div>

            <dl className="mt-5 space-y-2 text-[15px]">
              <div className="flex justify-between">
                <dt className="text-ink-soft">
                  {inr(q.pricePerNight)} × {nights} night{nights > 1 ? 's' : ''} × {rooms}
                </dt>
                <dd className="tnum font-semibold">{inr(q.subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-soft">GST at {q.gstRate}%</dt>
                <dd className="tnum font-semibold">{inr(q.gst)}</dd>
              </div>
              <div className="flex justify-between border-t border-line pt-3 text-lg">
                <dt className="font-bold">Total</dt>
                <dd className="tnum font-extrabold">{inr(q.total)}</dd>
              </div>
            </dl>

            {tooMany && (
              <p className="mt-3 rounded-lg bg-marigold-50 p-3 text-sm text-marigold-700">
                {selected.name} sleeps {selected.capacity}. Add {Math.ceil(guests / selected.capacity) - rooms} more{' '}
                {selected.capacity === 1 ? 'bed' : 'room'} or pick a bigger room.
              </p>
            )}
            {soldOut && !tooMany && (
              <p className="mt-3 rounded-lg bg-sindoor-50 p-3 text-sm text-sindoor">Not enough rooms of this type left for these dates. Try other dates or another room.</p>
            )}

            <button className="btn-primary mt-4 w-full py-3.5 text-base" onClick={reserve} disabled={tooMany || soldOut || nights < 1}>
              Reserve {selected.name.toLowerCase().startsWith('bed') ? 'bed' : 'room'}
            </button>
            <p className="mt-2 text-center text-xs text-ink-muted">You won’t be charged yet.</p>
          </div>
        </aside>
      </div>

      {nearby.length > 0 && (
        <section className="mt-16">
          <h2 className="mb-4 text-2xl font-bold">Other stays nearby</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {nearby.map(({ h, d }) => (
              <HotelCard key={h.id} h={h} distance={d} />
            ))}
          </div>
        </section>
      )}

      {lightbox != null && (
        <div className="fixed inset-0 z-[1400] flex flex-col bg-neel-950/95 text-white" role="dialog" aria-modal="true" aria-label="Photo viewer">
          <div className="flex items-center justify-between p-4">
            <p className="text-sm">
              {lightbox + 1} / {hotel.photos.length}
            </p>
            <button onClick={() => setLightbox(null)} className="rounded-full p-2 hover:bg-white/10" aria-label="Close photos">
              <X className="h-6 w-6" />
            </button>
          </div>
          <div className="relative flex flex-1 items-center justify-center px-4">
            <button
              className="absolute left-4 rounded-full bg-white/10 p-3 hover:bg-white/20"
              onClick={() => setLightbox((i) => ((i ?? 0) - 1 + hotel.photos.length) % hotel.photos.length)}
              aria-label="Previous photo"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
            <SmartImage src={hotel.photos[lightbox].url} alt="" className="max-h-[78vh] max-w-full rounded-lg object-contain" />
            <button
              className="absolute right-4 rounded-full bg-white/10 p-3 hover:bg-white/20"
              onClick={() => setLightbox((i) => ((i ?? 0) + 1) % hotel.photos.length)}
              aria-label="Next photo"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          </div>
          <p className="p-4 text-center text-sm text-neel-200">
            {hotel.photos[lightbox].actual ? 'Photo of this property' : 'Representative photo'} · {hotel.photos[lightbox].credit}
          </p>
        </div>
      )}
    </div>
  );
}
