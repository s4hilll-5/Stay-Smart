import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, LocateFixed, ReceiptIndianRupee } from 'lucide-react';
import SearchTicket from '../components/SearchTicket';
import { HotelCard } from '../components/HotelCards';
import { SectionHeading, SmartImage } from '../components/ui';
import { useCatalog } from '../context/CatalogContext';
import { CATEGORIES, DESTINATIONS } from '../data/destinations';
import { FEATURED } from '../data/featured';
import { dailyPick } from '../data/catalog';
import { num } from '../lib/format';

const HERO = [
  { id: 'f-taj-lake-palace-udaipur', caption: 'Taj Lake Palace, Udaipur' },
  { id: 'f-umaid-bhawan-palace-jodhpur', caption: 'Umaid Bhawan Palace, Jodhpur' },
  { id: 'f-brunton-boatyard-kochi', caption: 'Brunton Boatyard, Fort Kochi' },
];

export default function Home() {
  const { hotels, loading } = useCatalog();

  const counts = useMemo(() => {
    const byType = new Map<string, number>();
    const byTag = new Map<string, number>();
    const byCity = new Map<string, number>();
    const states = new Set<string>();
    for (const h of hotels) {
      byType.set(h.type, (byType.get(h.type) ?? 0) + 1);
      for (const t of h.tags) byTag.set(t, (byTag.get(t) ?? 0) + 1);
      byCity.set(h.city, (byCity.get(h.city) ?? 0) + 1);
      byCity.set(h.state, (byCity.get(h.state) ?? 0) + 1);
      if (h.state) states.add(h.state);
    }
    return { byType, byTag, byCity, states: states.size };
  }, [hotels]);

  const signature = useMemo(() => hotels.filter((h) => h.source === 'featured' || h.source === 'hosted').slice(0, 14), [hotels]);
  const budget = useMemo(
    () =>
      dailyPick(
        hotels.filter((h) => h.price <= 1500 && h.rating >= 4.3 && h.reviews > 30),
        8,
        'budget',
      ),
    [hotels],
  );
  const hills = useMemo(
    () => dailyPick(hotels.filter((h) => h.tags.includes('hill') && h.tags.includes('romantic') && h.rating >= 4.4), 8, 'hills'),
    [hotels],
  );

  const heroPhotos = HERO.map((x) => ({ ...x, f: FEATURED.find((f) => f.id === x.id) }));

  return (
    <>
      {/* HERO */}
      <section className="relative bg-neel pb-28 pt-10 text-white sm:pt-14">
        <div className="page grid items-center gap-10 lg:grid-cols-[1.05fr_1fr]">
          <div className="animate-ticket-in">
            <p className="text-[15px] font-semibold text-marigold-300">
              {loading ? 'Loading stays across India…' : `${num(hotels.length)} stays in ${counts.states} states and union territories`}
            </p>
            <h1 className="mt-3 font-display text-[56px] leading-[0.95] text-white sm:text-[76px]">
              Kahaan
              <br />
              rukoge?
            </h1>
            <p className="mt-5 max-w-lg text-lg leading-relaxed text-neel-100">
              Find a bunk in Manali, a haveli in Jaipur or a houseboat-side resort in Kerala. Every price is in rupees, and GST is added before
              you pay — not after.
            </p>
          </div>
          <div className="relative hidden h-[400px] sm:block" aria-hidden={false}>
            {heroPhotos.map((p, i) => (
              <figure
                key={p.id}
                className={`absolute overflow-hidden rounded-2xl border-4 border-neel-700 bg-neel-700 shadow-lift ${
                  i === 0 ? 'left-0 top-0 h-[260px] w-[62%]' : i === 1 ? 'right-0 top-10 h-[200px] w-[44%]' : 'bottom-0 left-[22%] h-[190px] w-[50%]'
                }`}
              >
                <SmartImage src={p.f?.photos[0]?.url} alt={p.caption} className="h-full w-full" />
                <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-3 pb-2 pt-8 text-sm font-semibold">
                  {p.caption}
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      <div className="page relative z-10 -mt-20">
        <SearchTicket />
      </div>

      {/* CATEGORIES */}
      <section className="page mt-14">
        <SectionHeading title="Browse by kind of stay" sub="From ₹400 dorm beds to private pool villas." />
        <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
          {CATEGORIES.map((c) => {
            const n = c.type ? counts.byType.get(c.type) : counts.byTag.get(c.tag!);
            const to = c.type ? `/search?type=${encodeURIComponent(c.type)}` : `/search?tag=${c.tag}`;
            return (
              <Link key={c.label} to={to} className="group w-[168px] shrink-0 snap-start">
                <div className="aspect-[4/5] overflow-hidden rounded-2xl">
                  <SmartImage src={c.image} alt="" className="h-full w-full transition duration-500 group-hover:scale-105" />
                </div>
                <p className="mt-2 font-bold leading-tight group-hover:text-neel">{c.label}</p>
                <p className="text-sm text-ink-muted">{n ? `${num(n)} stays` : '—'}</p>
              </Link>
            );
          })}
        </div>
      </section>

      {/* SIGNATURE */}
      <section className="page mt-16">
        <SectionHeading
          title="Palaces, forts and grand old hotels"
          sub="Real photos of each property. Rates shown are starting prices per room per night."
          action={
            <Link to="/search?tag=heritage&sort=rating" className="inline-flex items-center gap-1 font-semibold text-neel hover:underline">
              All heritage stays <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />
        <div className="no-scrollbar -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
          {signature.map((h) => (
            <div key={h.id} className="w-[290px] shrink-0 snap-start">
              <HotelCard h={h} />
            </div>
          ))}
        </div>
      </section>

      {/* DESTINATIONS */}
      <section className="page mt-16">
        <SectionHeading title="Where India is travelling" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {DESTINATIONS.map((d, i) => (
            <Link
              key={d.name}
              to={`/search?q=${encodeURIComponent(d.query)}`}
              className={`group relative overflow-hidden rounded-2xl ${i === 0 ? 'col-span-2 row-span-2 min-h-[320px]' : 'min-h-[156px]'}`}
            >
              <SmartImage src={d.image} alt={d.name} className="absolute inset-0 h-full w-full transition duration-700 group-hover:scale-105" />
              <div className="absolute inset-0 bg-gradient-to-t from-neel-950/85 via-neel-950/20 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                <p className={`font-display leading-none ${i === 0 ? 'text-5xl' : 'text-[28px]'}`}>{d.name}</p>
                <p className="mt-1 text-sm text-neel-100">{d.line}</p>
                <p className="mt-0.5 text-xs font-semibold text-marigold-300">{num(counts.byCity.get(d.query) ?? 0)} stays</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* NEAR ME */}
      <section className="page mt-16">
        <div className="grid items-center gap-6 overflow-hidden rounded-3xl bg-peacock p-6 text-white sm:p-10 md:grid-cols-[1.4fr_1fr]">
          <div>
            <h2 className="text-3xl font-extrabold text-white">Need somewhere tonight?</h2>
            <p className="mt-2 max-w-lg text-peacock-50">
              Open the map, allow location, and see every stay within 2 to 50 km of you — sorted by distance, with tonight’s starting price on each
              pin.
            </p>
            <Link to="/map?near=1" className="btn mt-6 bg-white text-peacock hover:bg-peacock-50">
              <LocateFixed className="h-4 w-4" /> Show stays near me
            </Link>
          </div>
          <MiniMapArt />
        </div>
      </section>

      {/* BUDGET */}
      {budget.length > 0 && (
        <section className="page mt-16">
          <SectionHeading
            title="Rated 4.3+ and under ₹1,500"
            sub="Hostels, guest houses and homestays guests keep coming back to."
            action={
              <Link to="/search?tag=budget&sort=rating" className="inline-flex items-center gap-1 font-semibold text-neel hover:underline">
                More budget stays <ArrowRight className="h-4 w-4" />
              </Link>
            }
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {budget.slice(0, 8).map((h) => (
              <HotelCard key={h.id} h={h} />
            ))}
          </div>
        </section>
      )}

      {hills.length > 0 && (
        <section className="page mt-16">
          <SectionHeading
            title="Cool, quiet and up in the hills"
            action={
              <Link to="/search?tag=hill&tag=romantic" className="inline-flex items-center gap-1 font-semibold text-neel hover:underline">
                All hill stays <ArrowRight className="h-4 w-4" />
              </Link>
            }
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {hills.slice(0, 4).map((h) => (
              <HotelCard key={h.id} h={h} />
            ))}
          </div>
        </section>
      )}

      {/* GST NOTE */}
      <section className="page mt-16">
        <div className="card flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:p-8">
          <ReceiptIndianRupee className="h-10 w-10 shrink-0 text-marigold-500" />
          <div className="flex-1">
            <h2 className="text-xl font-bold">How GST is added to your stay</h2>
            <p className="mt-1 text-ink-muted">
              Rooms up to ₹7,500 a night carry 5% GST. Rooms above ₹7,500 a night carry 18%. The rate is set by the price of one room for one night,
              and you’ll see the exact amount before paying.
            </p>
          </div>
          <div className="grid shrink-0 grid-cols-2 gap-3 text-center">
            <div className="rounded-xl bg-peacock-50 px-5 py-3">
              <p className="tnum text-2xl font-extrabold text-peacock">5%</p>
              <p className="text-xs font-semibold text-ink-muted">up to ₹7,500</p>
            </div>
            <div className="rounded-xl bg-marigold-50 px-5 py-3">
              <p className="tnum text-2xl font-extrabold text-marigold-700">18%</p>
              <p className="text-xs font-semibold text-ink-muted">above ₹7,500</p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

function MiniMapArt() {
  // A simple stylised "pins around you" drawing.
  const pins = [
    [30, 40, '₹1,850'],
    [150, 24, '₹4,200'],
    [210, 110, '₹899'],
    [60, 140, '₹2,499'],
    [190, 180, '₹6,750'],
  ] as const;
  return (
    <svg viewBox="0 0 280 220" className="mx-auto w-full max-w-[320px]" role="img" aria-label="Map pins with prices around your location">
      <circle cx="130" cy="110" r="96" fill="none" stroke="rgba(255,255,255,.35)" strokeDasharray="4 6" />
      <circle cx="130" cy="110" r="52" fill="none" stroke="rgba(255,255,255,.35)" strokeDasharray="4 6" />
      <circle cx="130" cy="110" r="9" fill="#fff" />
      <circle cx="130" cy="110" r="5" fill="#0F766E" />
      {pins.map(([x, y, p]) => (
        <g key={p} transform={`translate(${x},${y})`}>
          <rect width="58" height="24" rx="12" fill="#fff" />
          <text x="29" y="16" textAnchor="middle" fontSize="12" fontWeight="700" fill="#12142B" fontFamily="Mukta, sans-serif">
            {p}
          </text>
        </g>
      ))}
    </svg>
  );
}
