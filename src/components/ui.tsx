import { useState, type ImgHTMLAttributes, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Star } from 'lucide-react';
import { FALLBACK_IMAGE } from '../data/photos';
import type { StayType } from '../types';

/** Image that falls back to a neutral photo, then to a tinted block, so a broken link never shows the browser's broken-image icon. */
export function SmartImage({ src, alt, className = '', ...rest }: ImgHTMLAttributes<HTMLImageElement>) {
  const [stage, setStage] = useState(0);
  const current = stage === 0 ? src : stage === 1 ? FALLBACK_IMAGE : undefined;
  if (!current) {
    return <div className={`bg-gradient-to-br from-neel-100 to-neel-200 ${className}`} role="img" aria-label={alt} />;
  }
  return (
    <img
      src={current}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setStage((s) => s + 1)}
      className={`bg-neel-50 object-cover ${className}`}
      {...rest}
    />
  );
}

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <Link to="/" className="group inline-flex items-center gap-2" aria-label="Stay-Smart home">
      <svg viewBox="0 0 64 64" className="h-8 w-8 shrink-0" aria-hidden>
        <rect width="64" height="64" rx="14" fill={light ? '#F5A524' : '#1B2559'} />
        <path d="M14 40c0-9.9 8.1-18 18-18s18 8.1 18 18" fill="none" stroke={light ? '#1B2559' : '#F5A524'} strokeWidth="5" strokeLinecap="round" />
        <path d="M10 44h44" stroke={light ? '#1B2559' : '#F5A524'} strokeWidth="5" strokeLinecap="round" />
        <circle cx="32" cy="15" r="4" fill={light ? '#1B2559' : '#F5A524'} />
      </svg>
      <span className={`font-display text-[22px] leading-none ${light ? 'text-white' : 'text-neel'}`}>Stay-Smart</span>
    </Link>
  );
}

export function Stars({ n, className = '' }: { n: number; className?: string }) {
  if (!n) return null;
  return (
    <span className={`inline-flex items-center gap-0.5 text-marigold-500 ${className}`} aria-label={`${n}-star`}>
      {Array.from({ length: n }, (_, i) => (
        <Star key={i} className="h-3.5 w-3.5 fill-current" aria-hidden />
      ))}
    </span>
  );
}

export function RatingBadge({ rating, reviews, compact = false }: { rating: number; reviews?: number; compact?: boolean }) {
  if (reviews === 0 || !rating) {
    return <span className="rounded-md bg-marigold-100 px-1.5 py-0.5 text-sm font-bold text-marigold-700">New</span>;
  }
  const word = rating >= 4.6 ? 'Exceptional' : rating >= 4.3 ? 'Excellent' : rating >= 4.0 ? 'Very good' : rating >= 3.6 ? 'Good' : 'Fair';
  return (
    <span className="inline-flex items-center gap-2">
      <span className="tnum rounded-md bg-peacock px-1.5 py-0.5 text-sm font-bold leading-tight text-white">{rating.toFixed(1)}</span>
      {!compact && (
        <span className="text-sm leading-tight">
          <span className="font-semibold text-ink">{word}</span>
          {reviews != null && <span className="text-ink-muted"> · {reviews.toLocaleString('en-IN')} reviews</span>}
        </span>
      )}
    </span>
  );
}

const TYPE_TINT: Record<StayType, string> = {
  Hotel: 'bg-neel-50 text-neel-700',
  Resort: 'bg-peacock-50 text-peacock-700',
  Heritage: 'bg-marigold-50 text-marigold-700',
  Hostel: 'bg-sindoor-50 text-sindoor-600',
  Motel: 'bg-neel-50 text-neel-700',
  Lodge: 'bg-peacock-50 text-peacock-700',
  'Guest house': 'bg-neel-50 text-neel-700',
  Homestay: 'bg-marigold-50 text-marigold-700',
  Villa: 'bg-peacock-50 text-peacock-700',
  Apartment: 'bg-neel-50 text-neel-700',
};

export function TypeBadge({ type }: { type: StayType }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${TYPE_TINT[type]}`}>{type}</span>;
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-ink-muted" role="status">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-neel-200 border-t-neel" />
      <span>{label}…</span>
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-14 text-center">
      <h3 className="text-xl font-bold">{title}</h3>
      {body && <p className="mt-2 max-w-md text-ink-muted">{body}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function SectionHeading({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-[26px] font-extrabold tracking-tight sm:text-[30px]">{title}</h2>
        {sub && <p className="mt-1 max-w-2xl text-ink-muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}
