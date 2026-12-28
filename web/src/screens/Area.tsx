import type { ReactNode } from 'react';
import { api, type Area, type AreaData, type AreaId, type Indicator, type Row } from '../api.ts';
import { Filters, YearSwitch } from '../parts/Filters.tsx';
import { Failed, Waiting } from '../parts/states.tsx';
import { PageBand, PageBody } from '../plano/index.ts';
import { findIndicator, useArea, useFilters, useLoad, usePortal } from '../portal.ts';
import { useWords } from '../words.ts';

export interface View {
  area: Area;
  answer: AreaData;
  filters: ReturnType<typeof useFilters>;
  /** The indicator and its rows, ready for a card. */
  get: (id: string) => { area: Area; indicator: Indicator; rows: Row[] };
}

/** What the three areas share: title, year, filters, and one request that brings the whole page. */
export function AreaScreen({ id, children }: { id: AreaId; children: (view: View) => ReactNode }) {
  const { t, say, format } = useWords();
  const { session } = usePortal();
  const area = useArea(id);
  const filters = useFilters(Object.keys(area.filters));
  const { data, error, stale, retry } = useLoad(`${id}?${filters.query}`, () => api.area(id, filters.query));
  return (
    <>
      <PageBand title={say(area.name)} meta={t.through(format.day(filters.year === session.years.at(-1) ? session.cutoff : `${filters.year}-12-31`))} aside={<YearSwitch year={filters.year} onChange={filters.setYear} />} />
      <PageBody className="space-y-6">
        {error && !stale ? (
          // A filter that doesn’t exist would fail again, so the way out is to take it off.
          <Failed code={error} {...(error === 'invalid' ? { onRetry: filters.clear, action: t.clearFilters } : { onRetry: retry })} />
        ) : !data ? (
          <Waiting />
        ) : (
          <>
            <Filters area={area} options={data.options} filters={filters} />
            <div aria-busy={stale} className={`space-y-6 transition-opacity duration-150 ${stale ? 'opacity-60' : ''}`}>
              {children({ area, answer: data, filters, get: (one) => ({ area, indicator: findIndicator(area, one), rows: data.data[one] ?? [] }) })}
            </div>
          </>
        )}
      </PageBody>
    </>
  );
}
