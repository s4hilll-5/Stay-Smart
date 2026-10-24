import type { Hotel, HotelSummary, Photo, Room, StayTag, StayType } from '../types';
import { STAY_TAGS, STAY_TYPES } from '../types';
import { FEATURED } from './featured';
import { coverFor, galleryFor } from './photos';
import { hashString, mulberry32, pickMany } from '../lib/random';

/** Shape of /public/data/hotels-india.json (built from OpenStreetMap by scripts/build_catalog.py). */
interface CatalogFile {
  v: number;
  generated: string;
  source: string;
  types: string[];
  tags: string[];
  cities: [string, string][];
  rows: [string, string, number, number, number, number, number, number, number, number, number][];
}

let cache: Promise<HotelSummary[]> | null = null;
let meta: { generated: string; source: string; count: number } | null = null;

const FEATURED_OSM_IDS = new Set(FEATURED.map((f) => f.osmId).filter(Boolean) as string[]);

function searchKey(name: string, city: string, state: string, type: string): string {
  return `${name} ${city} ${state} ${type}`.toLowerCase();
}

export function featuredSummaries(): HotelSummary[] {
  return FEATURED.map((f) => ({
    id: f.id,
    name: f.name,
    type: f.type,
    stars: f.stars,
    city: f.city,
    state: f.state,
    lat: f.lat,
    lng: f.lng,
    price: f.price,
    rating: f.rating,
    reviews: f.reviews,
    tags: f.tags,
    cover: f.photos[0]?.url ?? '',
    source: 'featured' as const,
    search: searchKey(f.name, f.city, f.state, f.type),
  }));
}

/** Loads the 19k-stay India catalogue once (≈550 KB gzipped) and caches it in memory. */
export function loadCatalog(): Promise<HotelSummary[]> {
  if (cache) return cache;
  cache = fetch(`${import.meta.env.BASE_URL}data/hotels-india.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`Catalogue request failed (${r.status})`);
      return r.json() as Promise<CatalogFile>;
    })
    .then((file) => {
      const types = file.types as StayType[];
      const tags = file.tags as StayTag[];
      const out: HotelSummary[] = featuredSummaries();
      for (const r of file.rows) {
        const [id, name, t, lat, lng, stars, ci, price, rating10, reviews, bits] = r;
        if (FEATURED_OSM_IDS.has(id)) continue;
        const [city, state] = file.cities[ci];
        const type = types[t];
        const tg: StayTag[] = [];
        for (let i = 0; i < tags.length; i++) if (bits & (1 << i)) tg.push(tags[i]);
        const seed = hashString(id);
        out.push({
          id,
          name,
          type,
          stars,
          city,
          state,
          lat,
          lng,
          price,
          rating: rating10 / 10,
          reviews,
          tags: tg,
          cover: coverFor(seed, type, tg),
          source: 'osm',
          search: searchKey(name, city, state, type),
        });
      }
      meta = { generated: file.generated, source: file.source, count: out.length };
      return out;
    })
    .catch((err) => {
      cache = null;
      throw err;
    });
  return cache;
}

export function catalogMeta() {
  return meta;
}

/* ------------------------------------------------------------------ */
/* Detail generation for catalogue listings                            */
/* ------------------------------------------------------------------ */

type RoomTpl = [name: string, mult: number, capacity: number, beds: string, size: number];

const ROOM_TEMPLATES: Record<StayType, RoomTpl[]> = {
  Hotel: [
    ['Standard Room', 1, 2, '1 queen bed', 180],
    ['Deluxe Room', 1.22, 2, '1 king bed', 240],
    ['Premium Room', 1.5, 3, '1 king bed + sofa bed', 300],
    ['Executive Suite', 2.3, 3, '1 king bed · separate living room', 480],
  ],
  Resort: [
    ['Garden Cottage', 1, 2, '1 king bed', 320],
    ['Pool View Room', 1.3, 3, '1 king bed', 360],
    ['Family Villa', 1.85, 4, '2 queen beds', 620],
    ['Private Pool Villa', 2.6, 2, '1 king bed · plunge pool', 780],
  ],
  Heritage: [
    ['Heritage Room', 1, 2, '1 king bed', 280],
    ['Palace Room', 1.4, 2, '1 king bed · courtyard view', 360],
    ['Royal Suite', 2.4, 3, '1 king bed · sitting room', 650],
  ],
  Hostel: [
    ['Bed in 8-bed mixed dorm', 1, 1, '1 bunk bed with locker', 0],
    ['Bed in 6-bed female dorm', 1.12, 1, '1 bunk bed with locker', 0],
    ['Private double room', 3.1, 2, '1 double bed', 140],
  ],
  Motel: [
    ['Standard AC Room', 1, 2, '1 double bed', 160],
    ['Family Room', 1.45, 4, '2 double beds', 260],
  ],
  Lodge: [
    ['Standard Room', 1, 2, '1 double bed', 150],
    ['Cottage', 1.4, 3, '1 queen bed + single', 220],
    ['Family Room', 1.6, 4, '2 double beds', 260],
  ],
  'Guest house': [
    ['Standard Room', 1, 2, '1 double bed', 150],
    ['Deluxe Room', 1.25, 2, '1 queen bed', 190],
    ['Family Room', 1.6, 4, '2 double beds', 260],
  ],
  Homestay: [
    ['Cosy Room', 1, 2, '1 queen bed', 170],
    ['Family Room', 1.5, 4, '2 queen beds', 260],
  ],
  Villa: [
    ['Entire villa · 2 bedrooms', 1, 4, '2 king beds', 1400],
    ['Entire villa · 3 bedrooms', 1.45, 6, '3 king beds', 2100],
    ['Entire villa · 4 bedrooms', 1.9, 8, '4 king beds', 2900],
  ],
  Apartment: [
    ['Studio Apartment', 1, 2, '1 queen bed · kitchenette', 320],
    ['1BHK Apartment', 1.4, 3, '1 king bed + sofa bed', 550],
    ['2BHK Apartment', 1.95, 5, '2 queen beds', 900],
  ],
};

const BASE_AMENITIES = ['Free Wi-Fi', 'Hot water', 'Daily housekeeping', 'Power backup', '24-hour front desk'];

function amenitiesFor(type: StayType, stars: number, tags: StayTag[], rnd: () => number): string[] {
  const a = new Set<string>(BASE_AMENITIES);
  if (type !== 'Hostel' && !(tags.includes('hill') && stars <= 2)) a.add('Air conditioning');
  if (stars >= 2) a.add('Flat-screen TV');
  if (stars >= 3 || type === 'Resort') ['Restaurant', 'Room service', 'Free parking'].forEach((x) => a.add(x));
  if (stars >= 4) ['Gym', 'Spa', 'Bar', 'Airport transfers'].forEach((x) => a.add(x));
  if (tags.includes('pool') || (stars >= 4 && rnd() < 0.7) || type === 'Villa') a.add('Swimming pool');
  if (type === 'Hostel') ['Lockers', 'Common room', 'Shared kitchen', 'Laundry'].forEach((x) => a.add(x));
  if (type === 'Villa' || type === 'Apartment') ['Kitchen', 'Washing machine', 'Private entrance'].forEach((x) => a.add(x));
  if (type === 'Homestay') ['Home-cooked meals', 'Garden'].forEach((x) => a.add(x));
  if (type === 'Motel') ['Truck & car parking', 'Restaurant', '24-hour check-in'].forEach((x) => a.add(x));
  if (type === 'Lodge') ['Bonfire', 'Nature walks'].forEach((x) => a.add(x));
  if (tags.includes('hill')) ['Room heater', 'Mountain view'].forEach((x) => a.add(x));
  if (tags.includes('beach')) ['Sea-facing sit-out', 'Beach towels'].forEach((x) => a.add(x));
  if (tags.includes('wildlife')) a.add('Safari desk');
  if (tags.includes('workation')) a.add('Work desk');
  if (rnd() < 0.35) a.add('Pet friendly');
  if (rnd() < 0.5 && stars >= 2) a.add('Lift');
  if (rnd() < 0.55) a.add('Breakfast available');
  return [...a];
}

function describe(h: HotelSummary, rnd: () => number): string {
  const kind =
    h.type === 'Guest house' ? 'guest house' : h.type === 'Heritage' ? 'heritage stay' : h.type.toLowerCase();
  const starTxt = h.stars && !['Hostel', 'Guest house', 'Homestay', 'Lodge', 'Motel'].includes(h.type) ? `${h.stars}-star ` : '';
  const setting = h.tags.includes('beach')
    ? 'a short walk from the coast'
    : h.tags.includes('hill')
      ? 'up in the hills, with cool evenings for most of the year'
      : h.tags.includes('wildlife')
        ? 'close to the forest and safari gates'
        : h.tags.includes('pilgrimage')
          ? 'within easy reach of the main temples and ghats'
          : h.tags.includes('business')
            ? 'well connected to the business districts'
            : 'in a convenient part of town';
  const extra =
    h.type === 'Hostel'
      ? 'Expect bunk beds with personal lockers, a common room for meeting other travellers and staff who can sort out local trips.'
      : h.type === 'Villa'
        ? 'You get the whole place, so it works well for families and groups who want their own kitchen and space.'
        : h.type === 'Homestay'
          ? 'Your hosts live on site and are happy to cook regional meals and share tips on what to see.'
          : h.type === 'Motel'
            ? 'It suits road trips: park by your room, rest, and get back on the highway early.'
            : h.type === 'Heritage'
              ? 'Old architecture, carved woodwork and courtyards are part of the stay.'
              : h.type === 'Resort'
                ? 'There is space to slow down, with gardens, a pool area and in-house dining.'
                : rnd() < 0.5
                  ? 'Rooms are simple and clean, with what you need for a comfortable night.'
                  : 'Staff can help with taxis, sightseeing and early check-ins when rooms are free.';
  return `${h.name} is a ${starTxt}${kind} in ${h.city}, ${h.state}, ${setting}. ${extra}`;
}

function roomsFor(h: HotelSummary, rnd: () => number): Room[] {
  const tpl = ROOM_TEMPLATES[h.type];
  const n = Math.min(tpl.length, 2 + Math.floor(rnd() * (tpl.length - 1)));
  return tpl.slice(0, n).map(([name, mult, capacity, beds, size], i) => {
    const raw = h.price * mult;
    const price = i === 0 ? h.price : Math.round(raw / 50) * 50 - (raw > 1000 ? 1 : 0);
    const total = h.type === 'Villa' ? 1 : h.type === 'Hostel' && i < 2 ? 6 + Math.floor(rnd() * 10) : 2 + Math.floor(rnd() * 10);
    return {
      id: `r${i + 1}`,
      name,
      price,
      capacity,
      beds,
      size: size || undefined,
      total,
      refundable: rnd() < 0.7,
      breakfast: h.type !== 'Hostel' && rnd() < (h.stars >= 4 ? 0.8 : 0.35),
    };
  });
}

function policiesFor(h: HotelSummary, rnd: () => number): string[] {
  const p = ['Government-issued photo ID required at check-in (Aadhaar, passport, driving licence or voter ID)'];
  if (h.type !== 'Hostel') p.push(rnd() < 0.75 ? 'Unmarried couples welcome · local IDs accepted' : 'Couples need valid ID; local IDs accepted');
  else p.push('Dorm guests must be 18+');
  p.push(rnd() < 0.6 ? 'Free cancellation up to 48 hours before check-in on refundable rates' : 'Free cancellation up to 24 hours before check-in on refundable rates');
  if (rnd() < 0.5) p.push('Outside visitors not allowed in rooms after 9 PM');
  p.push('Smoking only in designated areas');
  return p;
}

function highlightsFor(h: HotelSummary): string[] {
  const out: string[] = [];
  if (h.tags.includes('beach')) out.push('Close to the beach');
  if (h.tags.includes('hill')) out.push('Hill-station views');
  if (h.tags.includes('heritage')) out.push('Heritage building');
  if (h.tags.includes('wildlife')) out.push('Near a national park');
  if (h.tags.includes('pilgrimage')) out.push('Near major temples');
  if (h.tags.includes('romantic')) out.push('Couple friendly');
  if (h.tags.includes('workation')) out.push('Good for long stays');
  if (h.tags.includes('budget')) out.push('Great value');
  if (h.rating >= 4.5) out.push(`Guests rate it ${h.rating}/5`);
  return out.slice(0, 4);
}

/** Full detail record for any listing (featured, OpenStreetMap or hosted). */
export function hotelDetails(h: HotelSummary, hosted?: Hotel | null): Hotel {
  if (hosted) return hosted;
  const seed = hashString(h.id);
  const rnd = mulberry32(seed);
  const featured = h.source === 'featured' ? FEATURED.find((f) => f.id === h.id) : undefined;
  const photos: Photo[] = featured
    ? [...featured.photos, ...galleryFor(seed, h.type, h.tags, h.cover, h.stars).slice(1, 1 + Math.max(0, 5 - featured.photos.length))]
    : galleryFor(seed, h.type, h.tags, h.cover, h.stars);
  const osmType = h.id[0] === 'n' ? 'node' : h.id[0] === 'w' ? 'way' : 'relation';
  return {
    ...h,
    address: featured?.address ?? `${h.city}, ${h.state}`,
    description: featured?.description ?? describe(h, rnd),
    photos,
    amenities: amenitiesFor(h.type, h.stars, h.tags, rnd),
    rooms: roomsFor(h, rnd),
    checkInTime: h.type === 'Hostel' ? '1:00 PM' : rnd() < 0.5 ? '12:00 PM' : '2:00 PM',
    checkOutTime: h.type === 'Hostel' ? '10:00 AM' : rnd() < 0.6 ? '11:00 AM' : '12:00 PM',
    policies: policiesFor(h, rnd),
    highlights: featured?.highlights ?? highlightsFor(h),
    osmUrl: h.source === 'osm' ? `https://www.openstreetmap.org/${osmType}/${h.id.slice(1)}` : undefined,
  };
}

/** Converts a hosted (admin-created) hotel into a summary so it can be listed and mapped. */
export function summaryFromHosted(h: Hotel): HotelSummary {
  return {
    id: h.id,
    name: h.name,
    type: h.type,
    stars: h.stars,
    city: h.city,
    state: h.state,
    lat: h.lat,
    lng: h.lng,
    price: h.rooms.length ? Math.min(...h.rooms.map((r) => r.price)) : h.price,
    rating: h.rating,
    reviews: h.reviews,
    tags: h.tags,
    cover: h.photos[0]?.url ?? h.cover,
    source: 'hosted',
    ownerId: h.ownerId,
    isActive: h.isActive,
    search: searchKey(h.name, h.city, h.state, h.type),
  };
}

export function typeIndex(t: StayType) {
  return STAY_TYPES.indexOf(t);
}
export function isTag(x: string): x is StayTag {
  return (STAY_TAGS as readonly string[]).includes(x);
}
export function isType(x: string): x is StayType {
  return (STAY_TYPES as readonly string[]).includes(x);
}

/** Random sample helper for home-page rails (deterministic per day). */
export function dailyPick<T>(arr: T[], n: number, salt = ''): T[] {
  const day = new Date().toISOString().slice(0, 10);
  return pickMany(arr, n, mulberry32(hashString(day + salt)));
}
