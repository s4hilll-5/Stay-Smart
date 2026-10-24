import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Map as MapIcon, SlidersHorizontal, X } from 'lucide-react';
import SearchTicket from '../components/SearchTicket';
import { HotelRow } from '../components/HotelCards';
import { EmptyState, Spinner } from '../components/ui';
import { useCatalog } from '../context/CatalogContext';
import { STAY_TAGS, STAY_TYPES, type HotelSummary, type StayTag, type StayType } from '../types';
import { TAG_LABEL } from '../data/destinations';
import { isTag, isType } from '../data/catalog';
import { distanceKm, recalledLocation } from '../lib/geo';
import { inr, num } from '../lib/format';

type Sort = 'recommended' | 'price-asc' | 'price-desc' | 'rating' | 'distance';
const PAGE = 20;

const PRICE_BANDS: { label: string; min?: number; max?: number }[] = [
  { label: 'Under ₹1,500', max: 1500 },
  { label: '₹1,500 – ₹3,000', min: 1500, max: 3000 },
  { label: '₹3,000 – ₹7,500', min: 3000, max: 7500 },
  { label: '₹7,500 – ₹15,000', min: 7500, max: 15000 },
  { label: '₹15,000+', min: 15000 },
];

export default function Search() {
  const { hotels, loading, error, retry } = useCatalog();
  const [params, setParams] = useSearchParams();
  const [shown, setShown] = useState(PAGE);
  const [drawer, setDrawer] = useState(false);
  const me = recalledLocation();

  const q = params.get('q') ?? '';
  const types = params.getAll('type').filter(isType) as StayType[];
  const tags = params.getAll('tag').filter(isTag) as StayTag[];
  const stars = params.getAll('stars').map(Number).filter((n) => n >= 1 && n <= 5);
  const min = Number(params.get('min')) || 0;
  const max = Number(params.get('max')) || 0;
  const minRating = Number(params.get('rating')) || 0;
  const sort = (params.get('sort') as Sort) || 'recommended';
  const keep = ['checkIn', 'checkOut', 'guests', 'rooms']
    .filter((k) => params.get(k))
    .map((k) => `${k}=${encodeURIComponent(params.get(k)!)}`)
    .join('&');

  useEffect(() => setShown(PAGE), [params]);

  const [results, typeCounts] = useMemo(() => {
    const tokens = q.toLowerCase().split(/[\s,]+/).filter(Boolean);
    const qLower = q.trim().toLowerCase();
    const counts = new Map<string, number>();
    let list: (HotelSummary & { _score: number; _d?: number })[] = [];
    for (const h of hotels) {
      if (tokens.length && !tokens.every((t) => h.search.includes(t))) continue;
      if (tags.length && !tags.every((t) => h.tags.includes(t))) continue;
      if (stars.length && !stars.includes(h.stars)) continue;
      if (min && h.price < min) continue;
      if (max && h.price > max) continue;
      if (minRating && h.rating < minRating) continue;
      counts.set(h.type, (counts.get(h.type) ?? 0) + 1);
      if (types.length && !types.includes(h.type)) continue;
      let score = h.rating * 2 + Math.log10(h.reviews + 1) * 0.8;
      if (h.source === 'featured') score += 2.5;
      if (h.source === 'hosted') score += 3;
      if (qLower && (h.city.toLowerCase() === qLower || h.state.toLowerCase() === qLower)) score += 1.5;
      list.push({ ...h, _score: score, _d: me ? distanceKm(me, h) : undefined });
    }
    const by: Record<Sort, (a: (typeof list)[0], b: (typeof list)[0]) => number> = {
      recommended: (a, b) => b._score - a._score,
      'price-asc': (a, b) => a.price - b.price,
      'price-desc': (a, b) => b.price - a.price,
      rating: (a, b) => b.rating - a.rating || b.reviews - a.reviews,
      distance: (a, b) => (a._d ?? 1e9) - (b._d ?? 1e9),
    };
    list = list.sort(by[sort] ?? by.recommended);
    return [list, counts] as const;
  }, [hotels, q, types.join(), tags.join(), stars.join(), min, max, minRating, sort, me?.lat]); // eslint-disable-line react-hooks/exhaustive-deps


  const update = (mut: (p: URLSearchParams) => void) => {
    const next = new URLSearchParams(params);
    mut(next);
    setParams(next, { replace: true });
  };
  const toggleMulti = (key: string, value: string) =>
    update((p) => {
      const all = p.getAll(key);
      p.delete(key);
      (all.includes(value) ? all.filter((v) => v !== value) : [...all, value]).forEach((v) => p.append(key, v));
    });
  const activeFilters = types.length + tags.length + stars.length + (min || max ? 1 : 0) + (minRating ? 1 : 0);

  const filters = (
    <div className="space-y-7">
      <FilterGroup title="Stay type">
        {STAY_TYPES.map((t) => (
          <Check key={t} checked={types.includes(t)} onChange={() => toggleMulti('type', t)} label={t} count={typeCounts.get(t)} />
        ))}
      </FilterGroup>
      <FilterGroup title="Price per night">
        {PRICE_BANDS.map((b) => {
          const on = (b.min ?? 0) === min && (b.max ?? 0) === max;
          return (
            <Check
              key={b.label}
              checked={on}
              onChange={() =>
                update((p) => {
                  p.delete('min');
                  p.delete('max');
                  if (!on) {
                    if (b.min) p.set('min', String(b.min));
                    if (b.max) p.set('max', String(b.max));
                  }
                })
              }
              label={b.label}
            />
          );
        })}
      </FilterGroup>
      <FilterGroup title="Good for">
        <div className="flex flex-wrap gap-2">
          {STAY_TAGS.filter((t) => t !== 'budget' && t !== 'luxury').map((t) => (
            <button key={t} className={`chip ${tags.includes(t) ? 'chip-on' : ''}`} onClick={() => toggleMulti('tag', t)} aria-pressed={tags.includes(t)}>
              {TAG_LABEL[t]}
            </button>
          ))}
        </div>
      </FilterGroup>
      <FilterGroup title="Star class">
        <div className="flex flex-wrap gap-2">
          {[1, 2, 3, 4, 5].map((s) => (
            <button key={s} className={`chip ${stars.includes(s) ? 'chip-on' : ''}`} onClick={() => toggleMulti('stars', String(s))} aria-pressed={stars.includes(s)}>
              {s}★
            </button>
          ))}
        </div>
      </FilterGroup>
      <FilterGroup title="Guest rating">
        {[4.5, 4.0, 3.5].map((r) => (
          <Check
            key={r}
            checked={minRating === r}
            onChange={() => update((p) => (minRating === r ? p.delete('rating') : p.set('rating', String(r))))}
            label={`${r}+ ${r >= 4.5 ? 'Exceptional' : r >= 4 ? 'Very good' : 'Good'}`}
          />
        ))}
      </FilterGroup>
      {activeFilters > 0 && (
        <button
          className="btn-ghost w-full"
          onClick={() =>
            update((p) => {
              ['type', 'tag', 'stars', 'min', 'max', 'rating'].forEach((k) => p.delete(k));
            })
          }
        >
          Clear all filters
        </button>
      )}
    </div>
  );

  const heading = q ? `Stays in ${q}` : types.length === 1 ? `${types[0]}s across India` : tags.length === 1 ? `${TAG_LABEL[tags[0]]} stays across India` : 'Stays across India';

  return (
    <div className="pb-10">
      <div className="border-b border-line bg-white py-4">
        <div className="page">
          <SearchTicket
            compact
            key={params.toString()}
            initial={{
              q,
              checkIn: params.get('checkIn') ?? undefined,
              checkOut: params.get('checkOut') ?? undefined,
              guests: Number(params.get('guests')) || undefined,
              rooms: Number(params.get('rooms')) || undefined,
            }}
            onSubmit={(v) =>
              update((p) => {
                v.q ? p.set('q', v.q) : p.delete('q');
                p.set('checkIn', v.checkIn);
                p.set('checkOut', v.checkOut);
                p.set('guests', String(v.guests));
                p.set('rooms', String(v.rooms));
              })
            }
          />
        </div>
      </div>

      <div className="page mt-6 grid gap-8 lg:grid-cols-[260px_1fr]">
        <aside className="hidden lg:block">
          <div className="sticky top-24">{filters}</div>
        </aside>

        <section>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-[28px] font-extrabold tracking-tight">{heading}</h1>
              <p className="text-ink-muted">
                {loading ? 'Loading the full catalogue…' : `${num(results.length)} ${results.length === 1 ? 'stay' : 'stays'} found`}
              </p>
            </div>
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <button className="btn-ghost lg:hidden" onClick={() => setDrawer(true)}>
                <SlidersHorizontal className="h-4 w-4" /> Filters{activeFilters ? ` (${activeFilters})` : ''}
              </button>
              <Link to={`/map${q ? `?q=${encodeURIComponent(q)}` : ''}`} className="btn-ghost">
                <MapIcon className="h-4 w-4" /> Map view
              </Link>
              <label className="sr-only" htmlFor="sort">
                Sort by
              </label>
              <select id="sort" className="field min-w-0 flex-1 py-2 sm:w-auto sm:flex-none" value={sort} onChange={(e) => update((p) => p.set('sort', e.target.value))}>
                <option value="recommended">Recommended</option>
                <option value="price-asc">Price: low to high</option>
                <option value="price-desc">Price: high to low</option>
                <option value="rating">Guest rating</option>
                {me && <option value="distance">Distance from you</option>}
              </select>
            </div>
          </div>

          {error && (
            <EmptyState
              title="The hotel catalogue didn’t load"
              body={`${error}. Signature stays are still listed below.`}
              action={
                <button className="btn-dark" onClick={retry}>
                  Try again
                </button>
              }
            />
          )}

          {loading && results.length < 60 && <Spinner label="Loading 19,000+ stays" />}

          {!loading && results.length === 0 && (
            <EmptyState
              title="No stays match all of those filters"
              body="Remove a filter or two, or try a nearby city."
              action={
                <button
                  className="btn-dark"
                  onClick={() => update((p) => ['type', 'tag', 'stars', 'min', 'max', 'rating'].forEach((k) => p.delete(k)))}
                >
                  Clear filters
                </button>
              }
            />
          )}

          <div className="space-y-4">
            {results.slice(0, shown).map((h) => (
              <HotelRow key={h.id} h={h} qs={keep} distance={h._d} />
            ))}
          </div>

          {results.length > shown && (
            <div className="mt-8 flex flex-col items-center gap-2">
              <button className="btn-dark px-8" onClick={() => setShown((s) => s + PAGE)}>
                Show {Math.min(PAGE, results.length - shown)} more
              </button>
              <p className="text-sm text-ink-muted">
                Showing {num(shown)} of {num(results.length)}
              </p>
            </div>
          )}
          {results.length > 0 && min + max > 0 && (
            <p className="mt-6 text-center text-xs text-ink-muted">
              Price filter uses the starting rate before GST ({min ? inr(min) : '₹0'} – {max ? inr(max) : 'any'}).
            </p>
          )}
        </section>
      </div>

      {drawer && (
        <div className="fixed inset-0 z-[1300] lg:hidden" role="dialog" aria-modal="true" aria-label="Filters">
          <div className="absolute inset-0 bg-neel-950/50" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 right-0 flex w-[88%] max-w-sm flex-col bg-white">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h2 className="text-lg font-bold">Filters</h2>
              <button onClick={() => setDrawer(false)} aria-label="Close filters" className="rounded p-1 hover:bg-neel-50">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-5">{filters}</div>
            <div className="border-t border-line p-4">
              <button className="btn-primary w-full" onClick={() => setDrawer(false)}>
                Show {num(results.length)} stays
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FilterGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-3 text-[15px] font-bold">{title}</legend>
      <div className="space-y-2">{children}</div>
    </fieldset>
  );
}

function Check({ checked, onChange, label, count }: { checked: boolean; onChange: () => void; label: string; count?: number }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-2 text-[15px]">
      <span className="flex items-center gap-2.5">
        <input type="checkbox" checked={checked} onChange={onChange} className="h-4 w-4 rounded border-line accent-neel" />
        {label}
      </span>
      {count != null && <span className="tnum text-sm text-ink-faint">{num(count)}</span>}
    </label>
  );
}
