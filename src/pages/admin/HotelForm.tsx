import { Suspense, lazy, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowUp, ImagePlus, Link2, LocateFixed, Plus, Trash2, Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useCatalog } from '../../context/CatalogContext';
import { api, friendlyError } from '../../services';
import { SmartImage, Spinner } from '../../components/ui';
import { STAY_TAGS, STAY_TYPES, type Hotel, type Photo, type Room, type StayTag, type StayType } from '../../types';
import { TAG_LABEL } from '../../data/destinations';
import { getCurrentPosition } from '../../lib/geo';
import { gstRateFor } from '../../lib/pricing';
import { inr } from '../../lib/format';

const LocationPicker = lazy(() => import('../../components/LocationPicker'));

export const INDIAN_STATES = [
  'Andaman & Nicobar', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh',
  'Dadra & Nagar Haveli and Daman & Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu & Kashmir', 'Jharkhand',
  'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha',
  'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];

const AMENITIES = [
  'Free Wi-Fi', 'Air conditioning', 'Hot water', 'Flat-screen TV', 'Daily housekeeping', 'Power backup', '24-hour front desk', 'Restaurant',
  'Room service', 'Free parking', 'Swimming pool', 'Spa', 'Gym', 'Bar', 'Airport transfers', 'Breakfast available', 'Kitchen', 'Lift',
  'Room heater', 'Mountain view', 'Sea-facing sit-out', 'Bonfire', 'Pet friendly', 'Work desk', 'Lockers', 'Common room', 'Laundry', 'EV charging',
];

const blankRoom = (i: number): Room => ({
  id: `r${i + 1}`,
  name: i === 0 ? 'Deluxe Room' : '',
  price: 3500,
  capacity: 2,
  beds: '1 queen bed',
  size: 220,
  total: 5,
  refundable: true,
  breakfast: false,
});

function slug(s: string) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
}

export default function HotelForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const nav = useNavigate();
  const { user } = useAuth();
  const { hostedById, hosted, hotels, refreshHosted } = useCatalog();
  const existing = id ? hostedById(id) : undefined;

  const [name, setName] = useState('');
  const [type, setType] = useState<StayType>('Hotel');
  const [stars, setStars] = useState(3);
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('Goa');
  const [lat, setLat] = useState(15.4909);
  const [lng, setLng] = useState(73.8278);
  const [tags, setTags] = useState<StayTag[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [photoUrl, setPhotoUrl] = useState('');
  const [rooms, setRooms] = useState<Room[]>([blankRoom(0)]);
  const [amenities, setAmenities] = useState<string[]>(['Free Wi-Fi', 'Air conditioning', 'Hot water', 'Daily housekeeping', '24-hour front desk']);
  const [checkInTime, setCheckInTime] = useState('12:00 PM');
  const [checkOutTime, setCheckOutTime] = useState('11:00 AM');
  const [policies, setPolicies] = useState(
    'Government-issued photo ID required at check-in\nUnmarried couples welcome · local IDs accepted\nFree cancellation up to 48 hours before check-in on refundable rates',
  );
  const [isActive, setIsActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!existing) return;
    setName(existing.name);
    setType(existing.type);
    setStars(existing.stars);
    setDescription(existing.description);
    setAddress(existing.address);
    setCity(existing.city);
    setState(existing.state);
    setLat(existing.lat);
    setLng(existing.lng);
    setTags(existing.tags);
    setPhotos(existing.photos);
    setRooms(existing.rooms);
    setAmenities(existing.amenities);
    setCheckInTime(existing.checkInTime);
    setCheckOutTime(existing.checkOutTime);
    setPolicies(existing.policies.join('\n'));
    setIsActive(existing.isActive !== false);
  }, [existing]);

  const cityNames = useMemo(() => {
    const m = new Map<string, string>();
    for (const h of hotels) if (!m.has(h.city)) m.set(h.city, h.state);
    return [...m.entries()].slice(0, 2000);
  }, [hotels]);

  if (editing && !existing && hosted.length === 0) return <Spinner label="Loading property" />;

  const centreOnCity = () => {
    const c = city.trim().toLowerCase();
    const pool = hotels.filter((h) => h.city.toLowerCase() === c);
    if (!pool.length) return toast.error('No stays in that city yet to centre on. Click the map instead.');
    const lats = pool.map((h) => h.lat).sort((a, b) => a - b);
    const lngs = pool.map((h) => h.lng).sort((a, b) => a - b);
    setLat(Number(lats[Math.floor(lats.length / 2)].toFixed(5)));
    setLng(Number(lngs[Math.floor(lngs.length / 2)].toFixed(5)));
    if (!state || state !== pool[0].state) setState(pool[0].state);
  };

  const addUrl = () => {
    const u = photoUrl.trim();
    if (!/^https:\/\/\S+$/.test(u)) return toast.error('Paste an https:// image link.');
    setPhotos((p) => [...p, { url: u, actual: true, credit: 'Photo supplied by the host' }]);
    setPhotoUrl('');
  };

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      for (const f of Array.from(files).slice(0, 8)) {
        const url = await api.uploadHotelImage(f);
        setPhotos((p) => [...p, { url, actual: true, credit: 'Photo supplied by the host' }]);
      }
      toast.success('Photos added');
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setUploading(false);
    }
  };

  const updateRoom = (i: number, patch: Partial<Room>) => setRooms((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const validate = () => {
    const e: Record<string, string> = {};
    if (name.trim().length < 3) e.name = 'Give the property a name guests will recognise.';
    if (description.trim().length < 40) e.description = 'Describe the stay in at least 40 characters.';
    if (!city.trim()) e.city = 'Enter the town or city.';
    if (!(lat >= 6 && lat <= 37.5 && lng >= 68 && lng <= 97.5)) e.location = 'Pick a location inside India on the map.';
    if (!photos.length) e.photos = 'Add at least one photo. The first photo is the cover.';
    if (!rooms.length) e.rooms = 'Add at least one room type.';
    rooms.forEach((r, i) => {
      if (!r.name.trim()) e[`room${i}`] = 'Name this room type.';
      else if (!(r.price >= 100 && r.price <= 500000)) e[`room${i}`] = 'Price must be between ₹100 and ₹5,00,000.';
      else if (!(r.total >= 1 && r.capacity >= 1)) e[`room${i}`] = 'Capacity and number of units must be at least 1.';
    });
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const save = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!user) return;
    if (!validate()) {
      toast.error('Fix the highlighted fields first.');
      return;
    }
    setBusy(true);
    const cleanRooms = rooms.map((r, i) => ({ ...r, id: r.id || `r${i + 1}`, price: Math.round(r.price), name: r.name.trim() }));
    const hotel: Hotel = {
      id: existing?.id ?? `h-${slug(name)}-${Math.random().toString(36).slice(2, 7)}`,
      name: name.trim(),
      type,
      stars,
      city: city.trim(),
      state,
      lat,
      lng,
      price: Math.min(...cleanRooms.map((r) => r.price)),
      rating: existing?.rating ?? 0,
      reviews: existing?.reviews ?? 0,
      tags: [...new Set([...tags, ...(Math.min(...cleanRooms.map((r) => r.price)) < 2000 ? (['budget'] as StayTag[]) : [])])],
      cover: photos[0].url,
      source: 'hosted',
      ownerId: existing?.ownerId ?? user.uid,
      isActive,
      search: '',
      address: address.trim() || `${city.trim()}, ${state}`,
      description: description.trim(),
      photos,
      amenities,
      rooms: cleanRooms,
      checkInTime,
      checkOutTime,
      policies: policies
        .split('\n')
        .map((p) => p.trim())
        .filter(Boolean),
      highlights: [],
      createdAt: existing?.createdAt,
    };
    try {
      await api.saveHostedHotel(hotel);
      await refreshHosted();
      toast.success(editing ? 'Changes saved' : `${hotel.name} is now live on Stay-Smart`);
      nav('/admin/properties');
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="px-4 py-6 sm:px-8" noValidate>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">{editing ? `Edit ${existing?.name ?? 'property'}` : 'Host a property'}</h1>
          <p className="text-ink-muted">Fill in the details guests see. You can edit everything later.</p>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" className="h-4 w-4 accent-neel" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            Live for guests
          </label>
          <button className="btn-primary" disabled={busy || uploading}>
            {busy ? 'Saving…' : editing ? 'Save changes' : 'Publish property'}
          </button>
        </div>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Section title="Basics">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Property name" error={errors.name} className="sm:col-span-2">
                <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Neel Kamal Heritage Haveli" />
              </Field>
              <Field label="Kind of stay">
                <select className="field" value={type} onChange={(e) => setType(e.target.value as StayType)}>
                  {STAY_TYPES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </Field>
              <Field label="Star class">
                <select className="field" value={stars} onChange={(e) => setStars(Number(e.target.value))}>
                  {[1, 2, 3, 4, 5].map((s) => (
                    <option key={s} value={s}>
                      {s} star{s > 1 ? 's' : ''}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Description" error={errors.description} className="sm:col-span-2">
                <textarea
                  rows={4}
                  className="field"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What makes the stay special, what’s nearby, and who it suits."
                />
              </Field>
              <fieldset className="sm:col-span-2">
                <legend className="label">Good for</legend>
                <div className="flex flex-wrap gap-2">
                  {STAY_TAGS.filter((t) => t !== 'budget' && t !== 'luxury').map((t) => (
                    <button
                      type="button"
                      key={t}
                      className={`chip ${tags.includes(t) ? 'chip-on' : ''}`}
                      onClick={() => setTags((ts) => (ts.includes(t) ? ts.filter((x) => x !== t) : [...ts, t]))}
                      aria-pressed={tags.includes(t)}
                    >
                      {TAG_LABEL[t]}
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>
          </Section>

          <Section title="Location">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Street address" className="sm:col-span-2">
                <input className="field" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Building, street, area, PIN code" />
              </Field>
              <Field label="Town or city" error={errors.city}>
                <input className="field" list="cities" value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Udaipur" />
                <datalist id="cities">
                  {cityNames.map(([c, s]) => (
                    <option key={c} value={c}>
                      {s}
                    </option>
                  ))}
                </datalist>
              </Field>
              <Field label="State / union territory">
                <select className="field" value={state} onChange={(e) => setState(e.target.value)}>
                  {INDIAN_STATES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" className="btn-ghost py-2 text-sm" onClick={centreOnCity}>
                Centre map on this city
              </button>
              <button
                type="button"
                className="btn-ghost py-2 text-sm"
                onClick={async () => {
                  try {
                    const p = await getCurrentPosition();
                    setLat(Number(p.lat.toFixed(5)));
                    setLng(Number(p.lng.toFixed(5)));
                  } catch (e) {
                    toast.error((e as Error).message);
                  }
                }}
              >
                <LocateFixed className="h-4 w-4" /> I’m at the property
              </button>
              <span className="self-center text-sm text-ink-muted">
                Click the map or drag the pin · {lat.toFixed(4)}, {lng.toFixed(4)}
              </span>
            </div>
            {errors.location && <p className="mt-2 text-sm text-sindoor">{errors.location}</p>}
            <div className="mt-3 h-[300px] overflow-hidden rounded-xl border border-line">
              <Suspense fallback={<Spinner label="Loading map" />}>
                <LocationPicker
                  lat={lat}
                  lng={lng}
                  onPick={(a, b) => {
                    setLat(a);
                    setLng(b);
                  }}
                />
              </Suspense>
            </div>
          </Section>

          <Section title="Rooms and prices">
            <p className="-mt-2 mb-4 text-sm text-ink-muted">Prices are per room per night before GST. Guests pay 5% GST up to ₹7,500 and 18% above.</p>
            {errors.rooms && <p className="mb-3 text-sm text-sindoor">{errors.rooms}</p>}
            <div className="space-y-4">
              {rooms.map((r, i) => (
                <div key={i} className="rounded-xl border border-line p-4">
                  <div className="grid gap-3 sm:grid-cols-6">
                    <Field label="Room type" className="sm:col-span-3">
                      <input className="field" value={r.name} onChange={(e) => updateRoom(i, { name: e.target.value })} placeholder="e.g. Lake View Suite" />
                    </Field>
                    <Field label="Price / night (₹)" className="sm:col-span-2">
                      <input className="field tnum" type="number" min={100} step={50} value={r.price} onChange={(e) => updateRoom(i, { price: Number(e.target.value) })} />
                    </Field>
                    <div className="flex items-end justify-end sm:col-span-1">
                      <button
                        type="button"
                        className="btn-danger px-3 py-2.5"
                        onClick={() => setRooms((rs) => rs.filter((_, j) => j !== i))}
                        disabled={rooms.length === 1}
                        aria-label="Remove room type"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <Field label="Sleeps" className="sm:col-span-1">
                      <input className="field tnum" type="number" min={1} max={20} value={r.capacity} onChange={(e) => updateRoom(i, { capacity: Number(e.target.value) })} />
                    </Field>
                    <Field label="Units" className="sm:col-span-1">
                      <input className="field tnum" type="number" min={1} max={500} value={r.total} onChange={(e) => updateRoom(i, { total: Number(e.target.value) })} />
                    </Field>
                    <Field label="Beds" className="sm:col-span-2">
                      <input className="field" value={r.beds} onChange={(e) => updateRoom(i, { beds: e.target.value })} />
                    </Field>
                    <Field label="Size (sq ft)" className="sm:col-span-2">
                      <input className="field tnum" type="number" min={0} value={r.size ?? 0} onChange={(e) => updateRoom(i, { size: Number(e.target.value) || undefined })} />
                    </Field>
                    <div className="flex flex-wrap items-center gap-4 sm:col-span-6">
                      <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" className="h-4 w-4 accent-neel" checked={r.refundable} onChange={(e) => updateRoom(i, { refundable: e.target.checked })} /> Free
                        cancellation
                      </label>
                      <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" className="h-4 w-4 accent-neel" checked={r.breakfast} onChange={(e) => updateRoom(i, { breakfast: e.target.checked })} /> Breakfast
                        included
                      </label>
                      {r.price > 0 && (
                        <span className="text-sm text-ink-muted">
                          Guest pays {inr(r.price + Math.round((r.price * gstRateFor(r.price)) / 100))} incl. {gstRateFor(r.price)}% GST
                        </span>
                      )}
                    </div>
                  </div>
                  {errors[`room${i}`] && <p className="mt-2 text-sm text-sindoor">{errors[`room${i}`]}</p>}
                </div>
              ))}
            </div>
            <button type="button" className="btn-ghost mt-4" onClick={() => setRooms((rs) => [...rs, { ...blankRoom(rs.length), id: `r${Date.now().toString(36)}` }])}>
              <Plus className="h-4 w-4" /> Add room type
            </button>
          </Section>

          <Section title="Amenities and rules">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {AMENITIES.map((a) => (
                <label key={a} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-neel"
                    checked={amenities.includes(a)}
                    onChange={() => setAmenities((as) => (as.includes(a) ? as.filter((x) => x !== a) : [...as, a]))}
                  />
                  {a}
                </label>
              ))}
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Field label="Check-in from">
                <input className="field" value={checkInTime} onChange={(e) => setCheckInTime(e.target.value)} />
              </Field>
              <Field label="Check-out by">
                <input className="field" value={checkOutTime} onChange={(e) => setCheckOutTime(e.target.value)} />
              </Field>
              <Field label="House rules (one per line)" className="sm:col-span-2">
                <textarea rows={4} className="field" value={policies} onChange={(e) => setPolicies(e.target.value)} />
              </Field>
            </div>
          </Section>
        </div>

        <aside className="space-y-6">
          <Section title="Photos">
            <p className="-mt-2 mb-3 text-sm text-ink-muted">Upload real photos of your property. The first one is the cover.</p>
            {errors.photos && <p className="mb-3 text-sm text-sindoor">{errors.photos}</p>}
            <div className="grid grid-cols-2 gap-2">
              {photos.map((p, i) => (
                <div key={p.url + i} className="group relative aspect-[4/3] overflow-hidden rounded-lg border border-line">
                  <SmartImage src={p.url} alt={`Photo ${i + 1}`} className="h-full w-full" />
                  {i === 0 && <span className="absolute left-1.5 top-1.5 rounded bg-neel px-1.5 py-0.5 text-[11px] font-bold text-white">Cover</span>}
                  <div className="absolute inset-x-0 bottom-0 flex justify-end gap-1 bg-gradient-to-t from-black/60 to-transparent p-1.5">
                    {i > 0 && (
                      <button
                        type="button"
                        className="rounded bg-white/90 p-1"
                        aria-label="Move photo earlier"
                        onClick={() => setPhotos((ps) => {
                          const c = [...ps];
                          [c[i - 1], c[i]] = [c[i], c[i - 1]];
                          return c;
                        })}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button type="button" className="rounded bg-white/90 p-1 text-sindoor" aria-label="Remove photo" onClick={() => setPhotos((ps) => ps.filter((_, j) => j !== i))}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              <label className="grid aspect-[4/3] cursor-pointer place-items-center rounded-lg border-2 border-dashed border-line text-center text-sm text-ink-muted hover:border-neel-300">
                <span>
                  {uploading ? <Upload className="mx-auto h-5 w-5 animate-pulse" /> : <ImagePlus className="mx-auto h-5 w-5" />}
                  {uploading ? 'Uploading…' : 'Upload photos'}
                </span>
                <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e) => upload(e.target.files)} disabled={uploading} />
              </label>
            </div>
            <div className="mt-3 flex gap-2">
              <input className="field py-2 text-sm" value={photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} placeholder="…or paste an image link (https://)" />
              <button type="button" className="btn-ghost px-3" onClick={addUrl} aria-label="Add image link">
                <Link2 className="h-4 w-4" />
              </button>
            </div>
          </Section>

          <div className="card sticky top-24 p-5">
            <p className="text-sm font-semibold text-ink-muted">Listing preview</p>
            <p className="mt-1 text-lg font-bold">{name || 'Your property name'}</p>
            <p className="text-sm text-ink-muted">
              {type} · {city || 'City'}, {state}
            </p>
            <p className="tnum mt-3 text-2xl font-extrabold">
              {rooms.length ? inr(Math.min(...rooms.map((r) => r.price || 0))) : '—'} <span className="text-sm font-medium text-ink-muted">/ night</span>
            </p>
            <button className="btn-primary mt-4 w-full" disabled={busy || uploading}>
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Publish property'}
            </button>
          </div>
        </aside>
      </div>
    </form>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="mb-4 text-xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Field({ label, error, className = '', children }: { label: string; error?: string; className?: string; children: ReactNode }) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{label}</span>
      {children}
      {error && <span className="mt-1 block text-sm text-sindoor">{error}</span>}
    </label>
  );
}
