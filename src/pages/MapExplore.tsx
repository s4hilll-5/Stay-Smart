import L from '../lib/leaflet';
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { Circle, MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Crosshair, List, LocateFixed, Map as MapIcon, Search as SearchIcon, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { useCatalog } from '../context/CatalogContext';
import { useDestinationIndex } from '../components/SearchTicket';
import { RatingBadge, SmartImage, Spinner, TypeBadge } from '../components/ui';
import { distanceKm, formatKm, getCurrentPosition, INDIA_CENTER, recalledLocation, type LatLng } from '../lib/geo';
import { inr, num } from '../lib/format';
import type { HotelSummary, StayType } from '../types';

const RADII = [2, 5, 10, 25, 50];
const TYPE_FILTERS: { label: string; types: StayType[] }[] = [
  { label: 'All', types: [] },
  { label: 'Hotels', types: ['Hotel'] },
  { label: 'Hostels', types: ['Hostel'] },
  { label: 'Homestays & guest houses', types: ['Homestay', 'Guest house'] },
  { label: 'Resorts', types: ['Resort'] },
  { label: 'Villas & apartments', types: ['Villa', 'Apartment'] },
  { label: 'Heritage', types: ['Heritage'] },
  { label: 'Lodges & motels', types: ['Lodge', 'Motel'] },
];
const PRICE_CAPS = [0, 1500, 3000, 7500, 15000];

const meIcon = L.divIcon({ className: '', html: '<div class="ss-me"></div>', iconSize: [16, 16], iconAnchor: [8, 8] });

function shortPrice(p: number) {
  return p >= 100000 ? `₹${Math.round(p / 1000)}K` : `₹${p.toLocaleString('en-IN')}`;
}

function popupHtml(h: HotelSummary, d?: number) {
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
  return `<div>
    <img src="${esc(h.cover)}" alt="" style="width:100%;height:120px;object-fit:cover;display:block;background:#EEF0F8" onerror="this.style.display='none'"/>
    <div style="padding:10px 12px 12px">
      <div style="font-size:11px;font-weight:700;color:#3B4A92">${esc(h.type)}${h.stars && !['Hostel', 'Guest house', 'Homestay', 'Lodge'].includes(h.type) ? ` · ${h.stars}★` : ''}</div>
      <div style="font-weight:700;font-size:15px;line-height:1.25;color:#12142B;margin-top:2px">${esc(h.name)}</div>
      <div style="font-size:12px;color:#5B6178;margin-top:2px">${esc(h.city)}${d != null ? ` · ${formatKm(d)}` : ''}</div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px">
        <span style="background:#0F766E;color:#fff;font-weight:700;font-size:12px;border-radius:6px;padding:2px 6px">${h.rating.toFixed(1)}</span>
        <span style="font-weight:800;font-size:15px;color:#12142B">${inr(h.price)}<span style="font-weight:500;font-size:11px;color:#5B6178"> /night</span></span>
      </div>
      <a href="/stay/${encodeURIComponent(h.id)}" data-stay="${esc(h.id)}" style="display:block;margin-top:10px;text-align:center;background:#F5A524;color:#12142B;font-weight:700;border-radius:10px;padding:8px;text-decoration:none">View stay</a>
    </div></div>`;
}

/**
 * Clustered markers for up to ~20k stays. Price pills appear once zoomed in.
 * Markers are added in small synchronous batches so a filter change or navigation
 * can cancel cleanly between batches (the plugin's own chunked mode can't be cancelled).
 */
function ClusterLayer({
  hotels,
  meRef,
  markersRef,
  onOpen,
}: {
  hotels: HotelSummary[];
  meRef: MutableRefObject<LatLng | null>;
  markersRef: MutableRefObject<Map<string, L.Marker>>;
  onOpen: (id: string) => void;
}) {
  const map = useMap();
  const nav = useNavigate();
  useEffect(() => {
    const group = L.markerClusterGroup({
      chunkedLoading: false,
      showCoverageOnHover: false,
      maxClusterRadius: 55,
      disableClusteringAtZoom: 15,
      spiderfyOnMaxZoom: true,
    });
    const markers = new Map<string, L.Marker>();
    const list: L.Marker[] = [];
    for (const h of hotels) {
      const m = L.marker([h.lat, h.lng], {
        icon: L.divIcon({
          className: '',
          html: `<div class="ss-price-pin" data-id="${h.id}">${shortPrice(h.price)}</div>`,
          iconSize: null as unknown as L.PointExpression,
          iconAnchor: [24, 12],
        }),
        title: h.name,
        riseOnHover: true,
      });
      m.bindPopup(() => popupHtml(h, meRef.current ? distanceKm(meRef.current, h) : undefined), {
        maxWidth: 260,
        minWidth: 240,
        autoPanPadding: [40, 40],
      });
      m.on('popupopen', () => onOpen(h.id));
      markers.set(h.id, m);
      list.push(m);
    }
    map.addLayer(group);
    markersRef.current = markers;
    (markersRef as unknown as { group?: L.MarkerClusterGroup }).group = group;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let i = 0;
    const BATCH = 2500;
    const step = () => {
      if (cancelled) return;
      group.addLayers(list.slice(i, i + BATCH));
      i += BATCH;
      if (i < list.length) timer = setTimeout(step, 30);
    };
    step();

    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest('a[data-stay]') as HTMLAnchorElement | null;
      if (a) {
        e.preventDefault();
        nav(`/stay/${encodeURIComponent(a.dataset.stay!)}`);
      }
    };
    const container = map.getContainer();
    container.addEventListener('click', onClick);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      container.removeEventListener('click', onClick);
      map.removeLayer(group);
    };
  }, [hotels, map, markersRef, meRef, nav, onOpen]);
  return null;
}

function BoundsWatcher({ onChange }: { onChange: (b: L.LatLngBounds, zoom: number) => void }) {
  const map = useMapEvents({
    moveend: () => onChange(map.getBounds(), map.getZoom()),
  });
  useEffect(() => {
    onChange(map.getBounds(), map.getZoom());
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function FlyTo({ target }: { target: { center: LatLng; zoom: number; key: number } | null }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.flyTo([target.center.lat, target.center.lng], target.zoom, { duration: 0.9 });
  }, [target, map]);
  return null;
}

export default function MapExplore() {
  const { hotels, loading } = useCatalog();
  const idx = useDestinationIndex();
  const [params, setParams] = useSearchParams();
  const [me, setMe] = useState<LatLng | null>(() => recalledLocation());
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [radius, setRadius] = useState(10);
  const [typeIdx, setTypeIdx] = useState(0);
  const [cap, setCap] = useState(0);
  const [bounds, setBounds] = useState<L.LatLngBounds | null>(null);
  const [zoom, setZoom] = useState(5);
  const [target, setTarget] = useState<{ center: LatLng; zoom: number; key: number } | null>(null);
  const [activeId, setActiveId] = useState<string | null>(params.get('focus'));
  const [mobileView, setMobileView] = useState<'map' | 'list'>('map');
  const [cityQ, setCityQ] = useState('');
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const listRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const types = TYPE_FILTERS[typeIdx].types;
    return hotels.filter((h) => (!types.length || types.includes(h.type)) && (!cap || h.price <= cap));
  }, [hotels, typeIdx, cap]);

  const locate = useCallback(async () => {
    setLocating(true);
    setLocError(null);
    try {
      const p = await getCurrentPosition();
      setMe(p);
      setTarget({ center: p, zoom: radius <= 5 ? 14 : radius <= 10 ? 13 : radius <= 25 ? 11 : 10, key: Date.now() });
      toast.success('Showing stays around you');
    } catch (e) {
      setLocError((e as Error).message);
    } finally {
      setLocating(false);
    }
  }, [radius]);

  // URL entry points: ?near=1, ?lat&lng&focus=, ?q=city
  useEffect(() => {
    if (params.get('near') === '1') {
      locate();
      const next = new URLSearchParams(params);
      next.delete('near');
      setParams(next, { replace: true });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const lat = Number(params.get('lat'));
    const lng = Number(params.get('lng'));
    if (lat && lng) {
      setTarget({ center: { lat, lng }, zoom: 15, key: Date.now() });
      return;
    }
    const q = params.get('q');
    if (q && hotels.length > 100) jumpTo(q);
  }, [hotels.length > 100]); // eslint-disable-line react-hooks/exhaustive-deps

  // When focus is set, open its popup once markers exist.
  useEffect(() => {
    const id = params.get('focus');
    if (!id) return;
    const t = setTimeout(() => {
      const m = markersRef.current.get(id);
      const group = (markersRef as unknown as { group?: L.MarkerClusterGroup }).group;
      if (m && group) group.zoomToShowLayer(m, () => m.openPopup());
    }, 1200);
    return () => clearTimeout(t);
  }, [filtered]); // eslint-disable-line react-hooks/exhaustive-deps

  function jumpTo(q: string) {
    const s = q.trim().toLowerCase();
    if (!s) return;
    const inPlace = hotels.filter((h) => h.city.toLowerCase() === s || h.state.toLowerCase() === s);
    const pool = inPlace.length ? inPlace : hotels.filter((h) => h.search.includes(s));
    if (!pool.length) {
      toast.error(`No stays found for “${q}”. Try a nearby town.`);
      return;
    }
    // median centre is robust to stray points
    const lats = pool.map((h) => h.lat).sort((a, b) => a - b);
    const lngs = pool.map((h) => h.lng).sort((a, b) => a - b);
    const c = { lat: lats[Math.floor(lats.length / 2)], lng: lngs[Math.floor(lngs.length / 2)] };
    const isState = inPlace.length > 0 && inPlace[0].state.toLowerCase() === s && inPlace[0].city.toLowerCase() !== s;
    setTarget({ center: c, zoom: isState ? 8 : pool.length > 1 ? 12 : 15, key: Date.now() });
  }

  const nearby = useMemo(() => {
    if (me) {
      const out: { h: HotelSummary; d: number }[] = [];
      const dLat = radius / 111;
      for (const h of filtered) {
        if (Math.abs(h.lat - me.lat) > dLat) continue;
        const d = distanceKm(me, h);
        if (d <= radius) out.push({ h, d });
      }
      return out.sort((a, b) => a.d - b.d);
    }
    if (!bounds || zoom < 9) return [];
    return filtered
      .filter((h) => bounds.contains([h.lat, h.lng]))
      .sort((a, b) => b.rating * Math.log10(b.reviews + 10) - a.rating * Math.log10(a.reviews + 10))
      .map((h) => ({ h, d: undefined as number | undefined }));
  }, [me, radius, filtered, bounds, zoom]);

  const focus = (h: HotelSummary) => {
    setActiveId(h.id);
    const m = markersRef.current.get(h.id);
    const group = (markersRef as unknown as { group?: L.MarkerClusterGroup }).group;
    setMobileView('map');
    if (m && group) group.zoomToShowLayer(m, () => m.openPopup());
  };

  const onOpen = useCallback((id: string) => {
    setActiveId(id);
    const el = listRef.current?.querySelector(`[data-row="${CSS.escape(id)}"]`);
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, []);

  const meRef = useRef<LatLng | null>(me);
  meRef.current = me;

  return (
    <div className="grid h-[calc(100vh-64px)] lg:grid-cols-[400px_1fr]">
      {/* Panel */}
      <aside className={`flex min-h-0 flex-col border-r border-line bg-white ${mobileView === 'list' ? 'flex' : 'hidden lg:flex'}`}>
        <div className="space-y-4 border-b border-line p-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">{me ? 'Stays near you' : 'Explore stays on the map'}</h1>
            <p className="text-sm text-ink-muted">
              {loading ? 'Loading 19,000+ stays…' : `${num(filtered.length)} stays on the map · zoom in to see prices`}
            </p>
          </div>

          <div className="flex gap-2">
            <button className="btn-dark flex-1" onClick={locate} disabled={locating}>
              <LocateFixed className="h-4 w-4" /> {locating ? 'Finding you…' : me ? 'Update my location' : 'Use my location'}
            </button>
            {me && (
              <button
                className="btn-ghost"
                onClick={() => {
                  setMe(null);
                  try {
                    sessionStorage.removeItem('ss_last_location');
                  } catch {
                    /* ignore */
                  }
                }}
                aria-label="Stop using my location"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          {locError && <p className="rounded-lg bg-marigold-50 p-3 text-sm text-marigold-700">{locError}</p>}

          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              jumpTo(cityQ);
            }}
          >
            <input
              className="field py-2"
              list="map-cities"
              placeholder="Jump to a city or state"
              value={cityQ}
              onChange={(e) => setCityQ(e.target.value)}
              aria-label="Jump to a city or state"
            />
            <datalist id="map-cities">
              {idx.cities.slice(0, 400).map((c) => (
                <option key={c.city + c.state} value={c.city}>
                  {c.state}
                </option>
              ))}
              {idx.states.map((s) => (
                <option key={s.state} value={s.state} />
              ))}
            </datalist>
            <button className="btn-ghost px-3" aria-label="Go">
              <SearchIcon className="h-4 w-4" />
            </button>
          </form>

          {me && (
            <div>
              <p className="mb-2 text-sm font-semibold">Within</p>
              <div className="flex flex-wrap gap-2">
                {RADII.map((r) => (
                  <button
                    key={r}
                    className={`chip ${radius === r ? 'chip-on' : ''}`}
                    onClick={() => {
                      setRadius(r);
                      setTarget({ center: me, zoom: r <= 2 ? 15 : r <= 5 ? 14 : r <= 10 ? 13 : r <= 25 ? 11 : 10, key: Date.now() });
                    }}
                  >
                    {r} km
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
            {TYPE_FILTERS.map((t, i) => (
              <button key={t.label} className={`chip shrink-0 ${typeIdx === i ? 'chip-on' : ''}`} onClick={() => setTypeIdx(i)}>
                {t.label}
              </button>
            ))}
          </div>
          <label className="flex items-center justify-between gap-3 text-sm">
            <span className="font-semibold">Max price per night</span>
            <select className="field w-auto py-1.5" value={cap} onChange={(e) => setCap(Number(e.target.value))}>
              {PRICE_CAPS.map((c) => (
                <option key={c} value={c}>
                  {c ? `Up to ${inr(c)}` : 'Any price'}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto">
          {loading && <Spinner label="Loading stays" />}
          {!loading && nearby.length === 0 && (
            <div className="p-6 text-center text-ink-muted">
              {me ? (
                <>
                  No stays match within {radius} km. Try a wider radius or a different stay type.
                </>
              ) : (
                <>
                  <Crosshair className="mx-auto mb-2 h-6 w-6 text-neel-300" />
                  Use your location, jump to a city, or zoom into the map to list stays here.
                </>
              )}
            </div>
          )}
          {nearby.length > 0 && (
            <p className="px-4 pt-3 text-sm font-semibold text-ink-muted">
              {me ? `${num(nearby.length)} within ${radius} km, nearest first` : `${num(nearby.length)} in this area, best rated first`}
            </p>
          )}
          <ul className="divide-y divide-line">
            {nearby.slice(0, 80).map(({ h, d }) => (
              <li key={h.id} data-row={h.id}>
                <button
                  onClick={() => focus(h)}
                  className={`flex w-full gap-3 p-4 text-left transition hover:bg-neel-50 ${activeId === h.id ? 'bg-neel-50' : ''}`}
                >
                  <SmartImage src={h.cover} alt="" className="h-20 w-24 shrink-0 rounded-lg" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <TypeBadge type={h.type} />
                      {d != null && <span className="text-xs font-bold text-peacock">{formatKm(d)}</span>}
                    </div>
                    <p className="mt-1 truncate font-bold">{h.name}</p>
                    <p className="truncate text-xs text-ink-muted">{h.city}</p>
                    <div className="mt-1.5 flex items-center justify-between">
                      <RatingBadge rating={h.rating} compact />
                      <span className="tnum font-extrabold">{inr(h.price)}</span>
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
          {nearby.length > 80 && <p className="p-4 text-center text-sm text-ink-muted">Zoom in or narrow the radius to see the rest.</p>}
          <p className="px-4 pb-4 text-[11px] leading-snug text-ink-faint">
            Locations from OpenStreetMap. Your location stays in this browser tab and is never saved to your account.
          </p>
        </div>
      </aside>

      {/* Map */}
      <div className={`relative min-h-0 ${mobileView === 'map' ? 'block' : 'hidden lg:block'}`}>
        <MapContainer center={[INDIA_CENTER.lat, INDIA_CENTER.lng]} zoom={5} minZoom={4} maxZoom={19} className="h-full w-full" preferCanvas>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            maxZoom={19}
          />
          <ClusterLayer hotels={filtered} meRef={meRef} markersRef={markersRef} onOpen={onOpen} />
          {me && (
            <>
              <Circle center={[me.lat, me.lng]} radius={radius * 1000} pathOptions={{ color: '#0F766E', weight: 1.5, fillColor: '#0F766E', fillOpacity: 0.06 }} />
              <Marker position={[me.lat, me.lng]} icon={meIcon} zIndexOffset={1000} />
            </>
          )}
          <BoundsWatcher
            onChange={(b, z) => {
              setBounds(b);
              setZoom(z);
            }}
          />
          <FlyTo target={target} />
        </MapContainer>

        <div className="pointer-events-none absolute inset-x-0 top-3 z-[500] flex justify-center px-3 lg:hidden">
          <button className="btn-dark pointer-events-auto shadow-pop" onClick={locate} disabled={locating}>
            <LocateFixed className="h-4 w-4" /> {locating ? 'Finding you…' : 'Near me'}
          </button>
        </div>
      </div>

      {/* Mobile toggle */}
      <div className="fixed bottom-5 left-1/2 z-[1000] -translate-x-1/2 lg:hidden">
        <button className="btn-primary shadow-lift" onClick={() => setMobileView((v) => (v === 'map' ? 'list' : 'map'))}>
          {mobileView === 'map' ? (
            <>
              <List className="h-4 w-4" /> List{nearby.length ? ` (${nearby.length})` : ''}
            </>
          ) : (
            <>
              <MapIcon className="h-4 w-4" /> Map
            </>
          )}
        </button>
      </div>
      <Link to="/search" className="sr-only">
        Switch to list search
      </Link>
    </div>
  );
}
