import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useSearchParams } from 'wouter';
import { ApiError, type Area, type AreaId, type Indicator, type Session, type User } from './api.ts';

export interface Portal {
  session: Session & { user: User };
  /** The session ended on the server, so the screen goes back to the start. */
  onSignedOut: () => void;
}
export const PortalContext = createContext<Portal | null>(null);
export const usePortal = () => useContext(PortalContext)!;

export function useArea(id: AreaId): Area {
  return usePortal().session.areas.find((a) => a.id === id)!;
}
export const findIndicator = (area: Area, id: string): Indicator => area.indicators.find((i) => i.id === id)!;

/** Loads when the key changes. The old data stays on screen, marked as `stale`, until the new one arrives. */
export function useLoad<T>(key: string, load: () => Promise<T>) {
  const { onSignedOut } = usePortal();
  const [state, setState] = useState<{ key: string; data: T | null; error: string | null }>({ key: '', data: null, error: null });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    load().then(
      (data) => current && setState({ key, data, error: null }),
      (e: unknown) => {
        if (!current) return;
        const code = e instanceof ApiError ? e.code : 'server';
        if (code === 'signed_out') onSignedOut();
        else setState((s) => ({ ...s, key, error: code }));
      },
    );
    return () => void (current = false);
    // The key says everything the request depends on.
  }, [key, attempt]);
  return { ...state, stale: state.key !== key, retry: useCallback(() => setAttempt((n) => n + 1), []), setData: (data: T) => setState({ key, data, error: null }) };
}

/** The year and the filters live in the address, so a view can be shared and the back button works. */
export function useFilters(names: string[]) {
  const { session } = usePortal();
  const [params, setParams] = useSearchParams();
  const latest = session.years.at(-1)!;
  const asked = Number(params.get('year'));
  const year = session.years.includes(asked) ? asked : latest;
  const active = Object.fromEntries(names.flatMap((n) => (params.get(n) ? [[n, params.get(n)!]] : []))) as Record<string, string>;
  const change = (next: Record<string, string>, nextYear = year) => setParams({ ...(nextYear === latest ? {} : { year: String(nextYear) }), ...next }, { replace: true });
  return {
    year,
    active,
    query: new URLSearchParams({ year: String(year), ...active }).toString(),
    setYear: (y: number) => change(active, y),
    /** Picking what is already picked takes the filter off. */
    pick: (name: string, value: string) => {
      const { [name]: old, ...rest } = active;
      change(value && value !== old ? { ...rest, [name]: value } : rest);
    },
    clear: () => change({}),
  };
}
