import { Link } from 'react-router-dom';
import { MapPin } from 'lucide-react';
import type { HotelSummary } from '../types';
import { inr } from '../lib/format';
import { gstRateFor } from '../lib/pricing';
import { formatKm } from '../lib/geo';
import { TAG_LABEL } from '../data/destinations';
import { RatingBadge, SmartImage, Stars, TypeBadge } from './ui';

function stayLink(h: HotelSummary, qs?: string) {
  return `/stay/${encodeURIComponent(h.id)}${qs ? `?${qs}` : ''}`;
}

function priceUnit(h: HotelSummary) {
  return h.type === 'Hostel' ? 'per bed / night' : h.type === 'Villa' ? 'per villa / night' : 'per night';
}

/** Vertical card for rails and grids. */
export function HotelCard({ h, qs, distance }: { h: HotelSummary; qs?: string; distance?: number }) {
  const gst = Math.round((h.price * gstRateFor(h.price)) / 100);
  return (
    <Link to={stayLink(h, qs)} className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-white transition hover:border-neel-300">
      <div className="relative aspect-[4/3] overflow-hidden">
        <SmartImage src={h.cover} alt={h.name} className="h-full w-full transition duration-500 group-hover:scale-[1.03]" />
        {h.source === 'featured' && (
          <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-xs font-bold text-neel">Signature stay</span>
        )}
        {h.source === 'hosted' && (
          <span className="absolute left-3 top-3 rounded-full bg-marigold px-2.5 py-1 text-xs font-bold text-ink">Hosted on Stay-Smart</span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="mb-1 flex items-center gap-2">
          <TypeBadge type={h.type} />
          <Stars n={h.type === 'Hostel' || h.type === 'Guest house' || h.type === 'Homestay' ? 0 : h.stars} />
        </div>
        <h3 className="line-clamp-2 text-[17px] font-bold leading-snug group-hover:text-neel">{h.name}</h3>
        <p className="mt-0.5 flex items-center gap-1 text-sm text-ink-muted">
          <MapPin className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">
            {h.city}, {h.state}
          </span>
          {distance != null && <span className="shrink-0 font-semibold text-peacock"> · {formatKm(distance)}</span>}
        </p>
        <div className="mt-auto flex items-end justify-between gap-2 pt-4">
          <RatingBadge rating={h.rating} reviews={h.reviews} compact />
          <div className="text-right">
            <p className="tnum text-lg font-extrabold leading-none">{inr(h.price)}</p>
            <p className="mt-1 text-xs text-ink-muted">
              +{inr(gst)} GST {priceUnit(h)}
            </p>
          </div>
        </div>
      </div>
    </Link>
  );
}

/** Horizontal result row for the search page. */
export function HotelRow({ h, qs, distance }: { h: HotelSummary; qs?: string; distance?: number }) {
  const gst = Math.round((h.price * gstRateFor(h.price)) / 100);
  return (
    <Link
      to={stayLink(h, qs)}
      className="group grid overflow-hidden rounded-2xl border border-line bg-white transition hover:border-neel-300 sm:grid-cols-[260px_1fr]"
    >
      <div className="relative aspect-[16/10] sm:aspect-auto sm:h-full sm:min-h-[200px]">
        <SmartImage src={h.cover} alt={h.name} className="absolute inset-0 h-full w-full" />
        {h.source === 'featured' && (
          <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-xs font-bold text-neel">Signature stay</span>
        )}
        {h.source === 'hosted' && (
          <span className="absolute left-3 top-3 rounded-full bg-marigold px-2.5 py-1 text-xs font-bold text-ink">Hosted on Stay-Smart</span>
        )}
      </div>
      <div className="grid gap-4 p-4 sm:p-5 md:grid-cols-[1fr_auto]">
        <div className="min-w-0">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <TypeBadge type={h.type} />
            <Stars n={['Hostel', 'Guest house', 'Homestay', 'Lodge'].includes(h.type) ? 0 : h.stars} />
          </div>
          <h3 className="text-xl font-bold leading-snug group-hover:text-neel">{h.name}</h3>
          <p className="mt-1 flex items-center gap-1 text-sm text-ink-muted">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            {h.city}, {h.state}
            {distance != null && <span className="font-semibold text-peacock"> · {formatKm(distance)} away</span>}
          </p>
          {h.tags.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {h.tags
                .filter((t) => t !== 'budget' && t !== 'luxury')
                .slice(0, 4)
                .map((t) => (
                  <span key={t} className="rounded-full bg-paper px-2.5 py-1 text-xs font-medium text-ink-soft">
                    {TAG_LABEL[t]}
                  </span>
                ))}
            </div>
          )}
          <div className="mt-4">
            <RatingBadge rating={h.rating} reviews={h.reviews} />
          </div>
        </div>
        <div className="flex flex-row items-end justify-between gap-3 border-t border-line pt-3 md:flex-col md:items-end md:border-l md:border-t-0 md:pl-5 md:pt-0">
          <div className="md:text-right">
            <p className="text-xs text-ink-muted">Starts at</p>
            <p className="tnum text-2xl font-extrabold leading-tight">{inr(h.price)}</p>
            <p className="text-xs text-ink-muted">
              +{inr(gst)} GST · {priceUnit(h)}
            </p>
          </div>
          <span className="btn-primary whitespace-nowrap">See rooms</span>
        </div>
      </div>
    </Link>
  );
}
