import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { featuredSummaries, loadCatalog, summaryFromHosted } from '../data/catalog';
import { api, isDemo, localBackend } from '../services';
import type { Hotel, HotelSummary } from '../types';

interface CatalogState {
  /** All bookable listings: signature + OpenStreetMap catalogue + active hosted properties. */
  hotels: HotelSummary[];
  hosted: Hotel[];
  loading: boolean;
  error: string | null;
  byId: (id: string) => HotelSummary | undefined;
  hostedById: (id: string) => Hotel | undefined;
  refreshHosted: () => Promise<void>;
  retry: () => void;
}

const Ctx = createContext<CatalogState | null>(null);

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [base, setBase] = useState<HotelSummary[]>(() => featuredSummaries());
  const [hosted, setHosted] = useState<Hotel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const refreshHosted = useCallback(async () => {
    try {
      setHosted(await api.listHostedHotels());
    } catch (err) {
      console.warn('[Stay-Smart] Could not load hosted properties', err);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    Promise.all([loadCatalog(), refreshHosted()])
      .then(([list]) => {
        if (!alive) return;
        setBase(list);
        if (isDemo) localBackend.ensureDemoData(list).catch(() => undefined);
      })
      .catch((err: Error) => alive && setError(err.message || 'The hotel catalogue could not be loaded.'))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [attempt, refreshHosted]);

  const value = useMemo<CatalogState>(() => {
    const hostedSummaries = hosted.filter((h) => h.isActive !== false).map(summaryFromHosted);
    const hotels = [...hostedSummaries, ...base];
    const index = new Map(hotels.map((h) => [h.id, h]));
    for (const h of hosted) if (!index.has(h.id)) index.set(h.id, summaryFromHosted(h));
    const hostedIndex = new Map(hosted.map((h) => [h.id, h]));
    return {
      hotels,
      hosted,
      loading,
      error,
      byId: (id) => index.get(id),
      hostedById: (id) => hostedIndex.get(id),
      refreshHosted,
      retry: () => setAttempt((a) => a + 1),
    };
  }, [base, hosted, loading, error, refreshHosted]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCatalog() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useCatalog must be used inside <CatalogProvider>');
  return v;
}
