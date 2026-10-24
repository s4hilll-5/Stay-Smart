import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, EyeOff, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useCatalog } from '../../context/CatalogContext';
import { api, friendlyError } from '../../services';
import { EmptyState, SmartImage, Stars, TypeBadge } from '../../components/ui';
import { inr, num } from '../../lib/format';
import type { Hotel } from '../../types';

export default function Properties() {
  const { hosted, hotels, refreshHosted } = useCatalog();
  const [deleting, setDeleting] = useState<Hotel | null>(null);
  const [busy, setBusy] = useState(false);

  const toggle = async (h: Hotel) => {
    try {
      await api.saveHostedHotel({ ...h, isActive: h.isActive === false });
      await refreshHosted();
      toast.success(h.isActive === false ? `${h.name} is live again` : `${h.name} is hidden from guests`);
    } catch (e) {
      toast.error(friendlyError(e));
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await api.deleteHostedHotel(deleting.id);
      await refreshHosted();
      toast.success(`${deleting.name} deleted`);
      setDeleting(null);
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const catalogueCount = hotels.filter((h) => h.source !== 'hosted').length;

  return (
    <div className="px-4 py-6 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Your properties</h1>
          <p className="text-ink-muted">
            Stays you host appear in search, on the map and in insights. The {num(catalogueCount)} catalogue listings are read-only.
          </p>
        </div>
        <Link to="/admin/properties/new" className="btn-primary">
          <Plus className="h-4 w-4" /> Host a property
        </Link>
      </div>

      <div className="mt-6 space-y-4">
        {hosted.length === 0 && (
          <EmptyState
            title="You haven’t listed a property yet"
            body="Add your hotel, homestay or villa with rooms, prices and photos. Guests can book it straight away."
            action={
              <Link to="/admin/properties/new" className="btn-primary">
                <Plus className="h-4 w-4" /> Host your first property
              </Link>
            }
          />
        )}
        {hosted.map((h) => {
          const from = h.rooms.length ? Math.min(...h.rooms.map((r) => r.price)) : h.price;
          return (
            <article key={h.id} className={`card grid overflow-hidden sm:grid-cols-[220px_1fr] ${h.isActive === false ? 'opacity-70' : ''}`}>
              <SmartImage src={h.photos[0]?.url ?? h.cover} alt="" className="h-40 w-full sm:h-full" />
              <div className="flex flex-col gap-3 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <TypeBadge type={h.type} />
                      <Stars n={h.stars} />
                      {h.isActive === false ? (
                        <span className="rounded-full bg-sindoor-50 px-2 py-0.5 text-xs font-bold text-sindoor">Hidden</span>
                      ) : (
                        <span className="rounded-full bg-peacock-50 px-2 py-0.5 text-xs font-bold text-peacock">Live</span>
                      )}
                    </div>
                    <h2 className="mt-1 text-xl font-bold">{h.name}</h2>
                    <p className="flex items-center gap-1 text-sm text-ink-muted">
                      <MapPin className="h-3.5 w-3.5" /> {h.city}, {h.state}
                    </p>
                  </div>
                  <p className="text-right">
                    <span className="text-xs text-ink-muted">From</span>
                    <br />
                    <span className="tnum text-xl font-extrabold">{inr(from)}</span>
                  </p>
                </div>
                <p className="text-sm text-ink-soft">
                  {h.rooms.length} room type{h.rooms.length === 1 ? '' : 's'} · {h.rooms.reduce((s, r) => s + r.total, 0)} units · {h.photos.length} photos
                </p>
                <div className="mt-auto flex flex-wrap gap-2">
                  <Link to={`/stay/${encodeURIComponent(h.id)}`} className="btn-ghost py-2 text-sm">
                    View listing
                  </Link>
                  <Link to={`/admin/properties/${encodeURIComponent(h.id)}/edit`} className="btn-ghost py-2 text-sm">
                    <Pencil className="h-4 w-4" /> Edit
                  </Link>
                  <button className="btn-ghost py-2 text-sm" onClick={() => toggle(h)}>
                    {h.isActive === false ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                    {h.isActive === false ? 'Make live' : 'Hide from guests'}
                  </button>
                  <button className="btn-danger py-2 text-sm" onClick={() => setDeleting(h)}>
                    <Trash2 className="h-4 w-4" /> Delete
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {deleting && (
        <div className="fixed inset-0 z-[1400] grid place-items-center p-4" role="dialog" aria-modal="true" aria-labelledby="del-title">
          <div className="absolute inset-0 bg-neel-950/50" onClick={() => !busy && setDeleting(null)} />
          <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-lift">
            <h2 id="del-title" className="text-xl font-bold">
              Delete {deleting.name}?
            </h2>
            <p className="mt-2 text-ink-muted">
              The listing disappears from search and the map. Existing bookings stay in Bookings and insights. To pause it instead, hide it from
              guests.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button className="btn-ghost" onClick={() => setDeleting(null)} disabled={busy}>
                Keep it
              </button>
              <button className="btn btn-danger" onClick={remove} disabled={busy}>
                {busy ? 'Deleting…' : 'Delete property'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
