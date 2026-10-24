import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, LocateFixed, MapPin, Minus, Plus, Search, Users } from 'lucide-react';
import { useCatalog } from '../context/CatalogContext';
import { addDays, nightsBetween, todayISO } from '../lib/format';

interface Props {
  initial?: { q?: string; checkIn?: string; checkOut?: string; guests?: number; rooms?: number };
  compact?: boolean;
  onSubmit?: (p: { q: string; checkIn: string; checkOut: string; guests: number; rooms: number }) => void;
}

interface Suggestion {
  label: string;
  sub: string;
  value: string;
  kind: 'city' | 'state' | 'stay';
  id?: string;
}

export function useDestinationIndex() {
  const { hotels } = useCatalog();
  return useMemo(() => {
    const cities = new Map<string, { city: string; state: string; n: number }>();
    const states = new Map<string, number>();
    for (const h of hotels) {
      const k = `${h.city}|${h.state}`;
      const c = cities.get(k);
      if (c) c.n++;
      else cities.set(k, { city: h.city, state: h.state, n: 1 });
      states.set(h.state, (states.get(h.state) ?? 0) + 1);
    }
    return {
      cities: [...cities.values()].sort((a, b) => b.n - a.n),
      states: [...states.entries()].map(([state, n]) => ({ state, n })).sort((a, b) => b.n - a.n),
    };
  }, [hotels]);
}

export default function SearchTicket({ initial, compact = false, onSubmit }: Props) {
  const nav = useNavigate();
  const { hotels } = useCatalog();
  const idx = useDestinationIndex();
  const today = todayISO();
  const [q, setQ] = useState(initial?.q ?? '');
  const [checkIn, setCheckIn] = useState(initial?.checkIn ?? addDays(today, 7));
  const [checkOut, setCheckOut] = useState(initial?.checkOut ?? addDays(today, 9));
  const [guests, setGuests] = useState(initial?.guests ?? 2);
  const [rooms, setRooms] = useState(initial?.rooms ?? 1);
  const [openSug, setOpenSug] = useState(false);
  const [openGuests, setOpenGuests] = useState(false);
  const [active, setActive] = useState(-1);
  const wrap = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) {
        setOpenSug(false);
        setOpenGuests(false);
      }
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const suggestions = useMemo<Suggestion[]>(() => {
    const s = q.trim().toLowerCase();
    if (!s) {
      return idx.cities.slice(0, 7).map((c) => ({ label: c.city, sub: `${c.state} · ${c.n.toLocaleString('en-IN')} stays`, value: c.city, kind: 'city' }));
    }
    const out: Suggestion[] = [];
    for (const c of idx.cities) {
      if (c.city.toLowerCase().startsWith(s) || (s.length > 2 && c.city.toLowerCase().includes(s))) {
        out.push({ label: c.city, sub: `${c.state} · ${c.n.toLocaleString('en-IN')} stays`, value: c.city, kind: 'city' });
      }
      if (out.length >= 5) break;
    }
    for (const st of idx.states) {
      if (st.state.toLowerCase().startsWith(s)) out.push({ label: st.state, sub: `State · ${st.n.toLocaleString('en-IN')} stays`, value: st.state, kind: 'state' });
    }
    if (s.length >= 3) {
      let n = 0;
      for (const h of hotels) {
        if (h.name.toLowerCase().includes(s)) {
          out.push({ label: h.name, sub: `${h.type} · ${h.city}`, value: h.name, kind: 'stay', id: h.id });
          if (++n >= 4) break;
        }
      }
    }
    return out.slice(0, 9);
  }, [q, idx, hotels]);

  const go = (dest = q) => {
    const ci = checkIn < today ? today : checkIn;
    let co = checkOut <= ci ? addDays(ci, 1) : checkOut;
    if (nightsBetween(ci, co) > 30) co = addDays(ci, 30);
    const payload = { q: dest.trim(), checkIn: ci, checkOut: co, guests, rooms };
    if (onSubmit) return onSubmit(payload);
    const p = new URLSearchParams();
    if (payload.q) p.set('q', payload.q);
    p.set('checkIn', ci);
    p.set('checkOut', co);
    p.set('guests', String(guests));
    p.set('rooms', String(rooms));
    nav(`/search?${p.toString()}`);
  };

  const choose = (sg: Suggestion) => {
    setOpenSug(false);
    if (sg.kind === 'stay' && sg.id) {
      nav(`/stay/${encodeURIComponent(sg.id)}?checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}&rooms=${rooms}`);
      return;
    }
    setQ(sg.value);
    go(sg.value);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setOpenSug(false);
    go();
  };

  const nights = nightsBetween(checkIn, checkOut);
  const fieldLabel = 'text-[12px] font-bold text-ink-muted';

  return (
    <form
      ref={wrap}
      onSubmit={submit}
      className={`relative grid rounded-2xl border border-line bg-white ${compact ? '' : 'shadow-lift'} md:grid-cols-[1.5fr_auto_1fr_auto_1fr_auto_1fr_auto_auto]`}
      role="search"
    >
      {/* Destination */}
      <div className="relative px-4 py-3">
        <label htmlFor="dest" className={fieldLabel}>
          Where to?
        </label>
        <div className="flex items-center gap-2">
          <MapPin className="h-4 w-4 shrink-0 text-neel" />
          <input
            id="dest"
            value={q}
            autoComplete="off"
            onFocus={() => setOpenSug(true)}
            onChange={(e) => {
              setQ(e.target.value);
              setOpenSug(true);
              setActive(-1);
            }}
            onKeyDown={(e) => {
              if (!openSug) return;
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActive((a) => Math.min(a + 1, suggestions.length - 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActive((a) => Math.max(a - 1, -1));
              } else if (e.key === 'Enter' && active >= 0) {
                e.preventDefault();
                choose(suggestions[active]);
              } else if (e.key === 'Escape') setOpenSug(false);
            }}
            placeholder="City, state or stay name"
            className="w-full bg-transparent py-1 text-[17px] font-semibold outline-none placeholder:font-normal placeholder:text-ink-faint"
            role="combobox"
            aria-expanded={openSug}
            aria-controls="dest-list"
            aria-autocomplete="list"
          />
        </div>
        {openSug && (
          <ul
            id="dest-list"
            role="listbox"
            className="absolute left-0 right-0 top-full z-[1050] mt-2 max-h-[360px] overflow-auto rounded-xl border border-line bg-white py-1 shadow-pop md:right-auto md:w-[380px]"
          >
            <li>
              <button
                type="button"
                onClick={() => nav('/map?near=1')}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-neel-50"
              >
                <LocateFixed className="h-4 w-4 text-peacock" />
                <span className="font-semibold text-peacock">Stays near me</span>
              </button>
            </li>
            {suggestions.map((sg, i) => (
              <li key={sg.kind + sg.label + i} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(sg)}
                  className={`flex w-full flex-col px-4 py-2 text-left hover:bg-neel-50 ${i === active ? 'bg-neel-50' : ''}`}
                >
                  <span className="font-semibold">{sg.label}</span>
                  <span className="text-xs text-ink-muted">{sg.sub}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="perf-x h-[2px] md:perf-y md:h-auto md:w-[2px]" aria-hidden />

      <div className="px-4 py-3">
        <label htmlFor="ci" className={fieldLabel}>
          Check-in
        </label>
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 shrink-0 text-neel" />
          <input
            id="ci"
            type="date"
            min={today}
            value={checkIn}
            onChange={(e) => {
              const v = e.target.value;
              setCheckIn(v);
              if (checkOut <= v) setCheckOut(addDays(v, 1));
            }}
            className="w-full bg-transparent py-1 text-[16px] font-semibold outline-none"
          />
        </div>
      </div>

      <div className="perf-x h-[2px] md:perf-y md:h-auto md:w-[2px]" aria-hidden />

      <div className="px-4 py-3">
        <label htmlFor="co" className={fieldLabel}>
          Check-out {nights > 0 && <span className="font-semibold text-neel">· {nights} night{nights > 1 ? 's' : ''}</span>}
        </label>
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 shrink-0 text-neel" />
          <input
            id="co"
            type="date"
            min={addDays(checkIn, 1)}
            max={addDays(checkIn, 30)}
            value={checkOut}
            onChange={(e) => setCheckOut(e.target.value)}
            className="w-full bg-transparent py-1 text-[16px] font-semibold outline-none"
          />
        </div>
      </div>

      <div className="perf-x h-[2px] md:perf-y md:h-auto md:w-[2px]" aria-hidden />

      <div className="relative px-4 py-3">
        <span className={fieldLabel}>Guests</span>
        <button
          type="button"
          onClick={() => setOpenGuests((o) => !o)}
          className="flex w-full items-center gap-2 py-1 text-left text-[16px] font-semibold"
          aria-expanded={openGuests}
        >
          <Users className="h-4 w-4 shrink-0 text-neel" />
          {guests} guest{guests > 1 ? 's' : ''} · {rooms} room{rooms > 1 ? 's' : ''}
        </button>
        {openGuests && (
          <div className="absolute right-0 top-full z-[1050] mt-2 w-[280px] rounded-xl border border-line bg-white p-4 shadow-pop">
            <Counter label="Guests" sub="Adults and children" value={guests} min={1} max={24} onChange={(v) => {
              setGuests(v);
              if (rooms > v) setRooms(v);
            }} />
            <div className="my-3 border-t border-line" />
            <Counter label="Rooms" value={rooms} min={1} max={Math.min(8, guests)} onChange={setRooms} />
            <button type="button" className="btn-dark mt-4 w-full" onClick={() => setOpenGuests(false)}>
              Done
            </button>
          </div>
        )}
      </div>

      <div className="perf-x hidden h-[2px] md:perf-y md:block md:h-auto md:w-[2px]" aria-hidden />

      <div className="p-3">
        <button type="submit" className="btn-primary h-full min-h-[52px] w-full px-6 text-base">
          <Search className="h-5 w-5" /> Search
        </button>
      </div>
    </form>
  );
}

function Counter({ label, sub, value, min, max, onChange }: { label: string; sub?: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center justify-between">
      <div>
        <p className="font-semibold">{label}</p>
        {sub && <p className="text-xs text-ink-muted">{sub}</p>}
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          className="grid h-8 w-8 place-items-center rounded-full border border-line disabled:opacity-40"
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          aria-label={`Fewer ${label.toLowerCase()}`}
        >
          <Minus className="h-4 w-4" />
        </button>
        <span className="tnum w-5 text-center font-bold">{value}</span>
        <button
          type="button"
          className="grid h-8 w-8 place-items-center rounded-full border border-line disabled:opacity-40"
          onClick={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
          aria-label={`More ${label.toLowerCase()}`}
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
